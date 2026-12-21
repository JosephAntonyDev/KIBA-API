import { rosterSQL, withRoster } from "../clans/membership";
import type { Links, Watch } from "./application";
import { Problem } from "../../shared/ports";
export function links(db: D1Database, owner: string): Links {
  const current = (id: string) =>
    db
      .prepare("SELECT token FROM event_links WHERE owner=? AND event=?")
      .bind(owner, id)
      .first<string>("token");
  return {
    current,
    async enable(id) {
      await db
        .prepare(
          "INSERT OR IGNORE INTO event_links(token,owner,event) SELECT ?,owner,id FROM resources WHERE owner=? AND collection='events' AND id=?",
        )
        .bind(crypto.randomUUID(), owner, id)
        .run();
      const token = await current(id);
      if (!token) throw new Problem(404, "Evento no encontrado.");
      return token;
    },
    async disable(id) {
      await db
        .prepare("DELETE FROM event_links WHERE owner=? AND event=?")
        .bind(owner, id)
        .run();
    },
  };
}
export function watch(db: D1Database): Watch {
  return async (token, revision) => {
    const row = await db
      .prepare(
        `SELECT r.revision, CASE WHEN r.revision<>? THEN r.body END AS body
 FROM event_links l JOIN resources r ON r.owner=l.owner AND r.collection=l.collection AND r.id=l.event
 WHERE l.token=?
 UNION ALL
 SELECT revision, CASE WHEN revision<>? THEN body END AS body FROM resources
 WHERE id=? AND collection='events' AND json_extract(body,'$.visibility')='public'
 LIMIT 1`,
      )
      .bind(revision, token, revision, token)
      .first<{ revision: number; body: string | null }>();
    return (
      row && {
        revision: row.revision,
        data: row.body ? JSON.parse(row.body) : null,
      }
    );
  };
}
export async function publicClan(db: D1Database, id: string) {
  const row = await db
    .prepare(
      `
 SELECT c.body, ${rosterSQL} AS linked FROM resources e JOIN resources c
 ON c.owner=e.owner AND c.collection='clans' AND c.id=json_extract(e.body,'$.clanId')
 WHERE e.collection='events' AND json_extract(e.body,'$.visibility')='public'
 AND c.id=? LIMIT 1`,
    )
    .bind(id)
    .first<{ body: string; linked: string }>();
  if (!row) return null;
  const { name, logo, cover, members } = withRoster(
    JSON.parse(row.body),
    JSON.parse(row.linked),
  );
  return { name, logo, cover, members };
}
