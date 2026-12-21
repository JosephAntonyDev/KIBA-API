import { membership } from "./modules/clans/membership";
import { invitations } from "./modules/clans/invitations";
import { invites } from "./modules/clans/inviteRoutes";
import { d1Repository } from "./shared/d1";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { Problem } from "./shared/ports";
import type { Env } from "./shared/http";
import { sessions } from "./modules/sessions/d1";
import { start, identify } from "./modules/sessions/application";
import { events } from "./modules/events/routes";
import { clans } from "./modules/clans/routes";
import { cors } from "hono/cors";
import { ensureResources } from "./shared/schema";
import { firebaseOwner } from "./modules/sessions/firebase";
import { profile } from "./modules/profile/routes";
import { links } from "./modules/sharing/d1";
import { sharing, spectators } from "./modules/sharing/routes";
const app = new Hono<Env>();
app.use(
  "*",
  cors({
    origin: (origin, c) =>
      origin === c.env.FRONTEND_ORIGIN ||
      (c.env.AUTH_MODE === "local" &&
        /^http:\/\/(localhost|127\.0\.0\.1):5173$/.test(origin))
        ? origin
        : null,
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    maxAge: 600,
  }),
);
app.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  if (
    c.env.RATE_LIMITER &&
    !(
      await c.env.RATE_LIMITER.limit({
        key: c.req.header("CF-Connecting-IP") ?? "local",
      })
    ).success
  )
    return c.json(
      { error: "Demasiadas solicitudes. Intenta en un minuto." },
      429,
    );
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
  await ensureResources(c.env.DB, true);
  return c.json({ ok: true });
});
app.post("/v1/sessions", async (c) =>
  c.env.AUTH_MODE !== "local"
    ? c.notFound()
    : c.json(await start(sessions(c.env.DB)), 201),
);
app.route("/v1/public", spectators);
app.use("/v1/*", async (c, next) => {
  const token = c.req.header("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  const owner =
    c.env.AUTH_MODE === "local"
      ? await identify(sessions(c.env.DB), token)
      : await firebaseOwner(c.env.FIREBASE_PROJECT_ID, token);
  await ensureResources(c.env.DB);
  c.set("links", links(c.env.DB, owner));
  c.set("profiles", d1Repository(c.env.DB, owner, "profiles"));
  c.set("invites", invitations(c.env.DB, owner));
  c.set(
    "clans",
    membership(c.env.DB, owner, d1Repository(c.env.DB, owner, "clans")),
  );
  c.set("events", d1Repository(c.env.DB, owner, "events"));
  if (
    c.env.AUTH_MODE !== "local" &&
    c.req.method !== "GET" &&
    !/^\/v1\/me\/?$/.test(c.req.path) &&
    !(await c.var.profiles.find("me"))?.data.username
  )
    throw new Problem(409, "Elige tu nombre de usuario antes de continuar.");
  await next();
});
app.route("/v1/me", profile);
app.route("/v1/events", sharing);
app.route("/v1/events", events);
app.route("/v1/invites", invites);
app.route("/v1/clans", clans);
app.notFound((c) => c.json({ error: "No encontrado." }, 404));
app.onError((err, c) => {
  if (err instanceof Problem) return c.json({ error: err.message }, err.status);
  console.error(err.name, err.message);
  return c.json({ error: "No se pudo procesar la solicitud." }, 500);
});
export default app;
