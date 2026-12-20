import { validate } from "./application";
import type { Competition } from "./model";
export type Change =
  { kind: "add" } | { kind: "rename" | "remove"; name: string };
export function changePlayer(
  event: Competition,
  change: Change,
  input: string,
) {
  if (!event.owned)
    throw Error("Solo el organizador puede modificar la lista.");
  const name = input.trim();
  const old = change.kind === "add" ? undefined : change.name;
  if (old !== undefined && !event.players.includes(old))
    throw Error("Participante desconocido.");
  if (change.kind !== "rename" && Object.keys(event.results).length)
    throw Error("Deshaz los resultados antes de modificar los cruces.");
  if (change.kind === "remove" && event.awards.some((a) => a.name === old))
    throw Error("Esta persona ya recibió un premio.");
  if (
    change.kind === "add" &&
    event.format === "wheel" &&
    event.awards.length === event.prizes.length
  )
    throw Error("El sorteo ya terminó.");
  const players =
    change.kind === "add"
      ? [...event.players, name]
      : change.kind === "remove"
        ? event.players.filter((n) => n !== old)
        : event.players.map((n) => (n === old ? name : n));
  const issue = validate({ ...event, players });
  if (issue) throw Error(issue);
  return {
    ...event,
    players,
    results: Object.fromEntries(
      Object.entries(event.results).map(([id, n]) => [
        id,
        n === old ? name : n,
      ]),
    ),
    awards: event.awards.map((a) => (a.name === old ? { ...a, name } : a)),
  };
}
