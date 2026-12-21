import { validNames } from "../../../core/community/names";
import { covers, logos } from "../../../core/shared/artwork";
import { Problem, save, load, type Repository } from "../../shared/ports";
export type Clan = {
  id: string;
  name: string;
  members: string[];
  linked?: string[];
  joined?: boolean;
  cover: string;
  logo: string;
};
export async function putClan(
  repo: Repository<Clan>,
  input: Omit<Clan, "id">,
  update?: { id: string; revision: number },
) {
  if (
    !validNames(input.members) ||
    !Object.hasOwn(covers, input.cover) ||
    !Object.hasOwn(logos, input.logo)
  )
    throw new Problem(422, "Revisa miembros, logo y portada.");
  if (update) {
    await load(repo, update.id, update.revision);
    await save(repo, { ...input, id: update.id }, update.revision);
    return repo.find(update.id);
  }
  const data = { ...input, id: crypto.randomUUID() };
  await repo.add(data);
  return { revision: 1, data };
}
