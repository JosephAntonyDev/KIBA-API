import { Hono } from "hono";
import { body, type Env } from "../../shared/http";
import { Problem } from "../../shared/ports";
import { spin } from "../raffles/application";
import { resolveMatch } from "../tournaments/application";
import { tournament } from "../../../core/tournament/application";
import { resetEvent, editEvent } from "../../../core/events/manage";
import { changePlayer } from "../../../core/events/changePlayer";
import { check, change, openEvent, remove } from "./application";
import { draft, version, result, edit, participants } from "./schema";
export const events = new Hono<Env>();
events.get("/", async (c) =>
  c.json(await c.var.events.list(c.req.query("after") ?? "")),
);
events.post("/", async (c) =>
  c.json(await openEvent(c.var.events, c.var.clans, await body(c, draft)), 201),
);
events.get("/:id", async (c) => {
  const item = await c.var.events.find(c.req.param("id"));
  if (!item) return c.notFound();
  return c.json({
    ...item,
    board: item.data.format === "wheel" ? undefined : tournament(item.data),
  });
});
events.post("/:id/draw", async (c) => {
  const { revision } = await body(c, version);
  return c.json(
    await change(c.var.events, c.req.param("id"), revision, (e) =>
      spin(e, () => crypto.getRandomValues(new Uint32Array(1))[0]),
    ),
  );
});
events.post("/:id/results", async (c) => {
  const { revision, matchId, winner } = await body(c, result);
  return c.json(
    await change(c.var.events, c.req.param("id"), revision, (e) =>
      resolveMatch(e, matchId, winner),
    ),
  );
});
events.post("/:id/reset", async (c) => {
  const { revision } = await body(c, version);
  return c.json(
    await change(c.var.events, c.req.param("id"), revision, resetEvent),
  );
});
events.patch("/:id/participants", async (c) => {
  const input = await body(c, participants);
  return c.json(
    await change(c.var.events, c.req.param("id"), input.revision, (e) => {
      try {
        return changePlayer(
          e,
          input,
          input.kind === "remove" ? "" : input.input,
        );
      } catch (err) {
        throw new Problem(422, (err as Error).message);
      }
    }),
  );
});
events.put("/:id", async (c) => {
  const { revision, ...input } = await body(c, edit);
  return c.json(
    await change(c.var.events, c.req.param("id"), revision, (e) => {
      const updates = { ...input, cover: input.cover ?? e.cover };
      check({ ...e, ...updates });
      try {
        return editEvent(e, updates);
      } catch (err) {
        throw new Problem(422, (err as Error).message);
      }
    }),
  );
});
events.delete("/:id", async (c) => {
  const { revision } = await body(c, version);
  await remove(c.var.events, c.req.param("id"), revision);
  return c.body(null, 204);
});
