import type { Repository, Snapshot } from "./ports";
type Row = { body: string; revision: number };
export function d1Repository<T extends { id: string }>(
  db: D1Database,
  owner: string,
  collection: "events" | "clans",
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
        "SELECT body,revision FROM documents " +
          scope +
          " AND id>? ORDER BY id LIMIT 20",
        after,
      ).all<Row>();
      return results.map(unpack);
    },
    async find(id) {
      const row = await query(
        "SELECT body,revision FROM documents " + scope + " AND id=?",
        id,
      ).first<Row>();
      return row && unpack(row);
    },
    async add(data) {
      await query(
        "INSERT INTO documents(owner,collection,id,body) VALUES (?,?,?,?)",
        data.id,
        JSON.stringify(data),
      ).run();
    },
    async replace(data, revision) {
      const result = await db
        .prepare(
          "UPDATE documents SET body=?, revision=revision+1 " +
            scope +
            " AND id=? AND revision=?",
        )
        .bind(JSON.stringify(data), owner, collection, data.id, revision)
        .run();
      return result.meta.changes === 1;
    },
    async remove(id, revision) {
      const result = await query(
        "DELETE FROM documents " + scope + " AND id=? AND revision=?",
        id,
        revision,
      ).run();
      return result.meta.changes === 1;
    },
  };
}
