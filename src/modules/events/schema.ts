import { z } from "zod";
import { revision, player } from "../../shared/http";
const plan = z.strictObject({
  opponents: z.int().min(0).max(49),
  target: z.int().min(0).max(147).multipleOf(3),
  minutes: z.int().min(1).max(180),
});
export const details = z.strictObject({
  visibility: z.enum(["public", "private"]).optional(),
  title: z.string().trim().min(1).max(45),
  game: z.string().trim().min(1).max(80),
  cover: z.string().max(80).optional(),
  prizes: z.array(z.string().trim().max(80)).min(1).max(50),
});
export const draft = details.extend({
  format: z.enum(["wheel", "cup", "league", "mixed"]),
  clanId: z.uuid().optional(),
  qualifiers: z.int().min(0).max(32).default(0),
  players: z.array(player).min(2).max(50).optional(),
  plan: plan.optional(),
});
export const version = z.strictObject({ revision });
export const result = version.extend({
  matchId: z.string().min(1).max(30),
  winner: player,
});
export const edit = details.extend({ revision, plan: plan.optional() });
export const participants = z.discriminatedUnion("kind", [
  version.extend({ kind: z.literal("add"), input: player }),
  version.extend({ kind: z.literal("rename"), name: player, input: player }),
  version.extend({ kind: z.literal("remove"), name: player }),
]);
