import { Problem } from "../../shared/ports";

// Member tokens are per-membership IDs, never Firebase account identifiers.
export function management(db: D1Database, account: string) {
  const changed = (count: number) => {
    if (!count)
      throw new Problem(409, "El registro ya cambió. Actualiza la lista.");
  };
  return {
    async access(clan: string) {
      const { results } = await db
        .prepare(
          `SELECT a.token AS id,a.kind,a.expires,json_extract(p.body,'$.username') AS username
 FROM clan_access a LEFT JOIN resources p ON p.collection='profiles' AND p.owner=a.account
 WHERE a.clan=? AND (a.kind='member' OR a.expires>?) ORDER BY a.expires DESC`,
        )
        .bind(clan, Date.now())
        .all();
      return results;
    },
    async cancel(clan: string, id: string) {
      const result = await db
        .prepare(
          "DELETE FROM clan_access WHERE clan=? AND token=? AND kind IN ('invite','link')",
        )
        .bind(clan, id)
        .run();
      changed(result.meta.changes);
    },
    async remove(clan: string, id?: string) {
      // A revoked seat is excluded from rosters and cannot reuse the group link.
      // A new personal invitation from the owner reactivates it.
      const match = id ? "token=?" : "account=?";
      const args = [clan, id ?? account];
      const condition = `clan=? AND ${match} AND kind='member'`;
      const [, result] = await db.batch([
        db
          .prepare(
            `UPDATE resources SET revision=revision+1 WHERE collection='clans' AND id=? AND EXISTS(SELECT 1 FROM clan_access WHERE ${condition})`,
          )
          .bind(clan, ...args),
        id
          ? db
              .prepare(
                `UPDATE clan_access SET kind='invite',expires=-1,token=? WHERE ${condition}`,
              )
              .bind(crypto.randomUUID(), ...args)
          : db
              .prepare(`DELETE FROM clan_access WHERE ${condition}`)
              .bind(...args),
      ]);
      changed(result.meta.changes);
    },
  };
}
