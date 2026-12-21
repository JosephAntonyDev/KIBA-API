import type { Repository } from "./ports";
import type { Clan } from "../modules/clans/application";
import type { Events } from "../modules/events/application";
import type { Context } from "hono";
import { z } from "zod";
import { Problem } from "./ports";
export type Env = {
  Bindings: {
    DB: D1Database;
    FIREBASE_PROJECT_ID: string;
    FRONTEND_ORIGIN: string;
    AUTH_MODE?: string;
    RATE_LIMITER?: RateLimit;
  };
  Variables: {
    invites: ReturnType<
      typeof import("../modules/clans/invitations").invitations
    >;
    links: import("../modules/sharing/application").Links;
    profiles: Repository<import("../modules/profile/routes").Profile>;
    events: Events;
    clans: Repository<Clan>;
  };
};
export const revision = z.int().positive();
export const player = z.string().trim().min(1).max(28);
export async function body<S extends z.ZodType>(
  c: Context<Env>,
  schema: S,
): Promise<z.output<S>> {
  if (c.req.header("content-type")?.split(";")[0].trim() !== "application/json")
    throw new Problem(400, "Se requiere JSON.");
  let input: unknown;
  try {
    input = await c.req.json();
  } catch {
    throw new Problem(400, "JSON inválido.");
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new Problem(
      422,
      "Datos inválidos en " +
        (parsed.error.issues[0].path.join(".") || "la solicitud") +
        ".",
    );
  return parsed.data;
}
