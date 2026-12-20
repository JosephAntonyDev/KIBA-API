import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import type { Env } from "../../shared/http";
import { ensureResources } from "../../shared/schema";
import { load } from "../../shared/ports";
import { spectatorView } from "./application";
import { gameFor } from "../../../core/games/library";
import { directory } from "./directory";
import { publicClan, watch } from "./d1";

export const sharing = new Hono<Env>();
sharing.get("/:id/share", async (c) => {
  const id = c.req.param("id");
  await load(c.var.events, id);
  return c.json({ token: await c.var.links.current(id) });
});
sharing.post("/:id/share", async (c) =>
  c.json({ token: await c.var.links.enable(c.req.param("id")) }),
);
sharing.delete("/:id/share", async (c) => {
  const id = c.req.param("id");
  await load(c.var.events, id);
  await c.var.links.disable(id);
  return c.body(null, 204);
});

export const spectators = new Hono<Env>();
spectators.get("/events", async (c) => {
  const query = z
    .object({
      type: z.enum(["todos", "torneos", "sorteos"]).default("todos"),
      clan: z.uuidv4().optional(),
      q: z.string().trim().max(80).default(""),
      game: z
        .string()
        .max(80)
        .refine((key) => !!gameFor(key))
        .optional(),
      status: z.enum(["Pendiente", "En curso", "Finalizado"]).optional(),
      before: z.coerce
        .number()
        .int()
        .positive()
        .default(Number.MAX_SAFE_INTEGER),
    })
    .safeParse(c.req.query());
  if (!query.success)
    return c.json({ error: "Filtro o página inválidos." }, 400);
  await ensureResources(c.env.DB);
  return c.json(await directory(c.env.DB, query.data));
});
spectators.get("/clans/:id", async (c) => {
  const id = c.req.param("id");
  if (!z.uuidv4().safeParse(id).success) return c.notFound();
  await ensureResources(c.env.DB);
  const clan = await publicClan(c.env.DB, id);
  return clan ? c.json(clan) : c.notFound();
});
spectators.get("/:token", async (c) => {
  const token = c.req.param("token");
  if (!z.uuidv4().safeParse(token).success) return c.notFound();
  await ensureResources(c.env.DB);
  const read = watch(c.env.DB);
  const first = await read(token, 0);
  if (!first?.data) return c.notFound();
  if (c.req.query("live") !== "1")
    return c.json({
      revision: first.revision,
      data: spectatorView(first.data),
    });
  const response = streamSSE(c, async (stream) => {
    let snapshot = first;
    // Rotate the stream before the free D1 per-request query limit.
    for (let tick = 0; tick < 30 && !stream.aborted; tick++) {
      if (snapshot.data)
        await stream.writeSSE({
          data: JSON.stringify(spectatorView(snapshot.data)),
          id: String(snapshot.revision),
        });
      else if (tick % 5 === 0)
        await stream.writeSSE({ event: "heartbeat", data: "live" });
      if (tick === 29) break;
      await stream.sleep(2000);
      if (stream.aborted) return;
      const next = await read(token, snapshot.revision);
      if (!next) {
        await stream.writeSSE({ event: "unavailable", data: "closed" });
        return;
      }
      snapshot = next;
    }
    if (!stream.aborted)
      await stream.writeSSE({ event: "renew", data: "renew" });
  });
  response.headers.set("Cache-Control", "no-store, no-transform");
  return response;
});
