import { covers, preset } from "../shared/artwork";
import { opponentCount } from "../tournament/schedule";
import { validNames } from "../community/names";
import type { Competition } from "./model";
export type Draft = { cover?: string } & Pick<
  Competition,
  | "visibility"
  | "clanId"
  | "clan"
  | "title"
  | "game"
  | "players"
  | "format"
  | "qualifiers"
  | "plan"
  | "prizes"
>;
export function validate(d: Draft) {
  const { title, game, players, qualifiers, format, prizes } = d;
  if (!title || !game) return "Escribe un nombre y un juego.";
  if (players.length < 2 || players.length > 50)
    return "Usa entre 2 y 50 participantes.";
  if (
    format === "mixed" &&
    (![2, 4, 8, 16, 32].includes(qualifiers) || qualifiers >= players.length)
  )
    return "Elige menos clasificados que participantes.";
  if (
    d.plan &&
    d.plan.target > 3 * opponentCount(players.length, d.plan.opponents)
  )
    return "Baja la meta de puntos antes de quitar participantes.";
  if (!validNames(players)) return "Usa nombres únicos de hasta 28 caracteres.";
  if (
    !prizes.length ||
    prizes.length > players.length ||
    (["mixed", "cup"].includes(format) && prizes.length > 3)
  )
    return "Revisa el número de lugares.";
}
export function defaultCover(format: Competition["format"]) {
  return format === "wheel" ? "gold" : format === "cup" ? "shadow" : "dragon";
}
export function create(draft: Draft, id: string): Competition {
  const { format } = draft;
  return {
    ...draft,
    visibility: draft.visibility ?? "private",
    owned: true,
    id,
    results: {},
    awards: [],
    cover: preset(covers, draft.cover, defaultCover(format)),
  };
}
