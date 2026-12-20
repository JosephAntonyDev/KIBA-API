import { d1Repository } from "./shared/d1";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { Problem } from "./shared/ports";
import type { Env } from "./shared/http";
import { sessions } from "./modules/sessions/d1";
import { start, identify } from "./modules/sessions/application";
import { events } from "./modules/events/routes";
import { clans } from "./modules/clans/routes";
const app = new Hono<Env>();
app.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
});
app.use(
  "*",
  bodyLimit({
    maxSize: 32768,
    onError: (c) => c.json({ error: "Solicitud demasiado grande." }, 413),
  }),
);
app.get("/health", async (c) => {
  await c.env.DB.prepare("SELECT id FROM documents LIMIT 1").first();
  return c.json({ ok: true });
});
app.post("/v1/sessions", async (c) =>
  c.json(await start(sessions(c.env.DB)), 201),
);
app.use("/v1/*", async (c, next) => {
  const token = c.req.header("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  const owner = await identify(sessions(c.env.DB), token);
  c.set("clans", d1Repository(c.env.DB, owner, "clans"));
  c.set("events", d1Repository(c.env.DB, owner, "events"));
  await next();
});
app.route("/v1/events", events);
app.route("/v1/clans", clans);
app.notFound((c) => c.json({ error: "No encontrado." }, 404));
app.onError((err, c) => {
  if (err instanceof Problem) return c.json({ error: err.message }, err.status);
  console.error(err.name, err.message);
  return c.json({ error: "No se pudo procesar la solicitud." }, 500);
});
export default app;
