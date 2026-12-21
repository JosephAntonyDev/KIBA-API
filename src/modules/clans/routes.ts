import { Hono } from "hono";
import { z } from "zod";
import { body, player, revision, type Env } from "../../shared/http";

import { putClan } from "./application";
const schema = z.strictObject({
  name: z.string().trim().min(1).max(35),
  members: z.array(player).min(1).max(50),
  logo: z.string().default("kiba"),
  cover: z.string().default("dragon"),
});
export const clans = new Hono<Env>();
clans.get("/", async (c) =>
  c.json(await c.var.clans.list(c.req.query("after") ?? "")),
);
clans.get("/:id", async (c) => {
  const item = await c.var.clans.find(c.req.param("id"));
  return item ? c.json(item) : c.notFound();
});
clans.post("/", async (c) =>
  c.json(await putClan(c.var.clans, await body(c, schema)), 201),
);
clans.put("/:id", async (c) => {
  const { revision: r, ...data } = await body(
    c,
    schema.extend({ revision, members: z.array(player).max(50) }),
  );
  return c.json(
    await putClan(c.var.clans, data, {
      id: c.req.param("id"),
      revision: r,
    }),
  );
});
