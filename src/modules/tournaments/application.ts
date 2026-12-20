import { record, tournament } from "../../../core/tournament/application";
import type { Competition } from "../../../core/events/model";
import { Problem } from "../../shared/ports";
export function resolveMatch(event: Competition, id: string, winner: string) {
  if (event.format === "wheel" || event.awards.length)
    throw new Problem(409, "El evento no admite resultados.");
  const { league, rounds } = tournament(event);
  const games = league && !league.done ? league.games : rounds.at(-1)?.games;
  const game = games?.find((g) => g.id === id);
  if (!game || game.winner || ![game.a, game.b].includes(winner))
    throw new Problem(422, "Duelo o ganador inválido.");
  return record(event, id, winner);
}
