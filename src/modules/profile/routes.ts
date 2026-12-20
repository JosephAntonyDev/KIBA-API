import { Hono } from "hono";
import { z } from "zod";
import { games } from "../../../core/games/library";
import { portraits, covers } from "../../../core/shared/artwork";
import { body, revision, type Env } from "../../shared/http";
import { save } from "../../shared/ports";

const update = z.strictObject({
  revision,
  username: z
    .string()
    .regex(/^[A-Za-z0-9_]{4,20}$/)
    .toLowerCase(),
  name: z.string().trim().min(1).max(40),
  bio: z.string().trim().max(160),
  avatar: z.string().refine((id) => Object.hasOwn(portraits, id)),
  cover: z.string().refine((id) => Object.hasOwn(covers, id)),
  favorites: z
    .array(z.string().refine((id) => games.some((game) => game.id === id)))
    .max(games.length)
    .refine((ids) => new Set(ids).size === ids.length),
  sound: z.boolean(),
});
export type Profile = Omit<z.infer<typeof update>, "revision" | "username"> & {
  id: string;
  username?: string;
};
export const profile = new Hono<Env>();
profile.get("/", async (c) => {
  const store = c.var.profiles;
  const current = await store.find("me");
  if (current) return c.json(current);
  await store.add({
    id: "me",
    name: "Rōnin",
    bio: "",
    avatar: "ronin",
    cover: "ronin",
    favorites: [],
    sound: true,
  });
  return c.json(await store.find("me"));
});
profile.put("/", async (c) => {
  const { revision, ...fields } = await body(c, update);
  return c.json(await save(c.var.profiles, { id: "me", ...fields }, revision));
});
