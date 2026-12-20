import { Problem } from "./ports";
import type { Repository, Snapshot } from "./ports";
type Row = { body: string; revision: number };
export function d1Repository<T extends { id: string }>(
  db: D1Database,
  owner: string,
  collection: "events" | "clans" | "profiles",
): Repository<T> {
  const query = (sql: string, ...values: (string | number)[]) =>
    db.prepare(sql).bind(owner, collection, ...values);
  const unpack = (row: Row): Snapshot<T> => ({
    revision: row.revision,
    data: JSON.parse(row.body),
  });
  const scope = "WHERE owner=? AND collection=?";
  return {
    async list(after) {
      const { results } = await query(
        "SELECT body,revision FROM resources " +
          scope +
          " AND id>? ORDER BY id LIMIT 20",
        after,
      ).all<Row>();
      return results.map(unpack);
    },
    async find(id) {
      const row = await query(
        "SELECT body,revision FROM resources " + scope + " AND id=?",
        id,
      ).first<Row>();
      return row && unpack(row);
    },
    async add(data) {
      await query(
        "INSERT INTO resources(owner,collection,id,body) VALUES (?,?,?,?)" +
          (collection === "profiles"
            ? " ON CONFLICT(owner,collection,id) DO NOTHING"
            : ""),
        data.id,
        JSON.stringify(data),
      ).run();
    },
    async replace(data, revision) {
      const result = await db
        .prepare(
          "UPDATE resources SET body=?, revision=revision+1 " +
            scope +
            " AND id=? AND revision=?",
        )
        .bind(JSON.stringify(data), owner, collection, data.id, revision)
        .run()
        .catch((err: unknown) => {
          if (
            collection === "profiles" &&
            err instanceof Error &&
            err.message.includes("UNIQUE constraint failed") &&
            err.message.includes("profile_username")
          ) {
            throw new Problem(
              409,
              "Ese nombre de usuario ya está en uso. Prueba con otro.",
            );
          }
          throw err;
        });
      return result.meta.changes === 1;
    },
    async remove(id, revision) {
      const result = await query(
        "DELETE FROM resources " + scope + " AND id=? AND revision=?",
        id,
        revision,
      ).run();
      // D1 includes cascaded link deletions in the affected row count.
      return result.meta.changes > 0;
    },
  };
}
