import { create, validate, type Draft } from "../../../core/events/application";
import type { Competition } from "../../../core/events/model";
import { covers } from "../../../core/shared/artwork";
import { gameFor } from "../../../core/games/library";
import { opponentCount } from "../../../core/tournament/schedule";
import {
  conflict,
  load,
  Problem,
  save,
  type Repository,
} from "../../shared/ports";
import type { Clan } from "../clans/application";
export type Events = Repository<Competition>;
export function check(draft: Draft) {
  const issue = validate(draft);
  if (issue) throw new Problem(422, issue);
  if (
    !gameFor(draft.game) ||
    (draft.cover !== undefined && !Object.hasOwn(covers, draft.cover))
  )
    throw new Problem(422, "Juego o portada desconocidos.");
  if (draft.plan) {
    const { opponents } = draft.plan;
    if (
      !["league", "mixed"].includes(draft.format) ||
      (opponents &&
        opponents !== opponentCount(draft.players.length, opponents))
    )
      throw new Problem(422, "Calendario inválido.");
  }
}
export async function openEvent(
  events: Events,
  clans: Repository<Clan>,
  input: Omit<Draft, "players" | "clan"> & { players?: string[] },
) {
  const clan = input.clanId ? await load(clans, input.clanId) : undefined;
  const draft = {
    ...input,
    clan: clan?.name,
    players: input.players ?? clan?.members ?? [],
  };
  check(draft);
  const data = create(draft, crypto.randomUUID());
  await events.add(data);
  return { revision: 1, data };
}
export async function change(
  events: Events,
  id: string,
  revision: number,
  apply: (event: Competition) => Competition,
) {
  const current = await load(events, id, revision);
  const next = apply(current);
  if (next.players.length !== current.players.length) check(next);
  return save(events, next, revision);
}
export async function remove(events: Events, id: string, revision: number) {
  await load(events, id, revision);
  if (!(await events.remove(id, revision))) throw conflict();
}
