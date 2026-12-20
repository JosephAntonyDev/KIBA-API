import { covers } from "../shared/artwork";
import type { Competition } from "./model";
import { validate } from "./application";
export function resetEvent(e: Competition): Competition {
  if (!e.owned) throw Error("Solo el creador puede reiniciar este evento.");
  return { ...e, results: {}, awards: [] };
}
export function editEvent(
  e: Competition,
  updates: Pick<
    Competition,
    "title" | "game" | "cover" | "prizes" | "plan" | "visibility"
  >,
): Competition {
  if (!e.owned) throw Error("Solo el creador puede editar este evento.");
  if (
    (e.awards.length || Object.keys(e.results).length) &&
    updates.prizes.length !== e.prizes.length
  )
    throw Error("Reinicia el evento antes de cambiar la cantidad de lugares.");
  if (!Object.hasOwn(covers, updates.cover))
    throw Error("Elige una portada del catálogo.");
  const next = {
    ...e,
    ...updates,
    awards: e.awards.map((a, i) => ({ ...a, prize: updates.prizes[i] })),
  };
  const issue = validate(next);
  if (issue) throw Error(issue);
  return next;
}
