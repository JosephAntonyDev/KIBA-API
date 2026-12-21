import type { Clan } from "./application";
import type { Repository } from "../../shared/ports";
import { Problem } from "../../shared/ports";

export const rosterSQL = `(SELECT json_group_array('@'||json_extract(p.body,'$.username'))
 FROM clan_access m JOIN resources p ON p.owner=m.account AND p.collection='profiles'
 WHERE m.clan=c.id AND m.kind='member')`;

export function withRoster(clan: Clan, linked: string[]) {
  const accounts = new Set(linked.map((n) => n.toLowerCase()));
  return {
    ...clan,
    linked,
    members: [
      ...clan.members.filter((n) => !accounts.has(n.toLowerCase())),
      ...linked,
    ],
  };
}

export function membership(
  db: D1Database,
  owner: string,
  own: Repository<Clan>,
): Repository<Clan> {
  const select = `SELECT c.body,c.revision,c.owner=? AS owned,${rosterSQL} AS linked
 FROM resources c WHERE c.collection='clans'`;
  type Row = { body: string; revision: number; owned: number; linked: string };
  function unpack(row: Row) {
    const data = withRoster(JSON.parse(row.body), JSON.parse(row.linked));
    return { revision: row.revision, data: { ...data, joined: !row.owned } };
  }
  return {
    ...own,
    async list(after) {
      const { results } = await db
        .prepare(
          select +
            ` AND c.id>? AND (c.owner=? OR c.id IN
 (SELECT clan FROM clan_access WHERE account=? AND kind='member')) ORDER BY c.id LIMIT 20`,
        )
        .bind(owner, after, owner, owner)
        .all<Row>();
      return results.map(unpack);
    },
    async find(id) {
      const row = await db
        .prepare(select + " AND c.owner=? AND c.id=?")
        .bind(owner, owner, id)
        .first<Row>();
      return row ? unpack(row) : null;
    },
    async replace(data, revision) {
      const current = await this.find(data.id);
      if (!current) return false;
      const linked = current.data.linked ?? [];
      if (
        data.members.length + linked.length > 50 ||
        linked.some((name) =>
          data.members.some((n) => n.toLowerCase() === name.toLowerCase()),
        )
      )
        throw new Problem(
          422,
          "Revisa los usuarios vinculados y el límite de 50 integrantes.",
        );
      return own.replace(data, revision);
    },
  };
}
