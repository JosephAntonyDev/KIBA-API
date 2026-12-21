import { Hono } from "hono";
import { z } from "zod";
import { body, type Env } from "../../shared/http";
import { load, Problem } from "../../shared/ports";

export const invites = new Hono<Env>();
invites.get("/", async (c) =>
  c.json(await c.var.invites.list(c.req.query("token"))),
);
invites.post("/:clan", async (c) => {
  const clan = await load(c.var.clans, c.req.param("clan"));
  const { username } = await body(
    c,
    z.strictObject({
      username: z
        .string()
        .regex(/^@?[a-zA-Z0-9_]{4,20}$/)
        .optional(),
    }),
  );
  if (clan.members.length >= 50) throw new Problem(409, "El clan está lleno.");
  return c.json(
    await c.var.invites.issue(clan.id, username?.replace(/^@/, "")),
  );
});
invites.delete("/:clan/link", async (c) => {
  const clan = await load(c.var.clans, c.req.param("clan"));
  await c.var.invites.revoke(clan.id);
  return c.body(null, 204);
});
invites.post("/:token/accept", async (c) => {
  if (!(await c.var.profiles.find("me"))?.data.username)
    throw new Problem(409, "Elige tu nombre de usuario.");
  await c.var.invites.accept(c.req.param("token"));
  return c.body(null, 204);
});
invites.delete("/:token", async (c) => {
  await c.var.invites.decline(c.req.param("token"));
  return c.body(null, 204);
});
invites.get("/:clan/access", async (c) => {
  const clan = await load(c.var.clans, c.req.param("clan"));
  return c.json(await c.var.invites.access(clan.id));
});
invites.delete("/:clan/pending/:id", async (c) => {
  const clan = await load(c.var.clans, c.req.param("clan"));
  await c.var.invites.cancel(clan.id, c.req.param("id"));
  return c.body(null, 204);
});
invites.delete("/:clan/members/:id", async (c) => {
  const clan = await load(c.var.clans, c.req.param("clan"));
  await c.var.invites.remove(clan.id, c.req.param("id"));
  return c.body(null, 204);
});
invites.delete("/:clan/leave", async (c) => {
  await c.var.invites.remove(c.req.param("clan"));
  return c.body(null, 204);
});
