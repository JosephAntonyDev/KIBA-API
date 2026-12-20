import type { Sessions } from "./application";
export function sessions(db: D1Database): Sessions {
  return {
    async issue(hash, owner, expires) {
      await db
        .prepare("INSERT INTO sessions(digest,owner,expires) VALUES(?,?,?)")
        .bind(hash, owner, expires)
        .run();
    },
    lookup: (hash, now) =>
      db
        .prepare("SELECT owner FROM sessions WHERE digest=? AND expires>?")
        .bind(hash, now)
        .first<string>("owner"),
  };
}
