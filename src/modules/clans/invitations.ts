import { management } from "./management";
import { Problem } from "../../shared/ports";
const ttl = 7 * 24 * 60 * 60 * 1000;
const preview = `SELECT a.token,a.clan,json_extract(c.body,'$.name') AS name,
 json_extract(c.body,'$.logo') AS logo FROM clan_access a
 JOIN resources c ON c.collection='clans' AND c.id=a.clan`;

export function invitations(db: D1Database, account: string) {
  return {
    ...management(db, account),
    async issue(clan: string, username?: string) {
      const recipient = username
        ? await db
            .prepare(
              "SELECT owner FROM resources WHERE collection='profiles' AND lower(json_extract(body,'$.username'))=?",
            )
            .bind(username.toLowerCase())
            .first<string>("owner")
        : "";
      if (recipient === null)
        throw new Problem(404, "No encontramos ese usuario.");
      if (recipient === account)
        throw new Problem(409, "Ya eres el propietario del clan.");
      const now = Date.now();
      const result = await db
        .prepare(
          `INSERT INTO clan_access(clan,account,kind,token,expires)
 VALUES(?,?,?,?,?) ON CONFLICT(clan,account) DO UPDATE SET
 token=CASE WHEN clan_access.expires>? THEN clan_access.token ELSE excluded.token END,
 expires=excluded.expires WHERE clan_access.kind!='member' RETURNING token`,
        )
        .bind(
          clan,
          recipient,
          username ? "invite" : "link",
          crypto.randomUUID(),
          now + ttl,
          now,
        )
        .first<string>("token");
      if (!result) throw new Problem(409, "Ese usuario ya pertenece al clan.");
      return username ? { sent: true } : { token: result };
    },
    async revoke(clan: string) {
      await db
        .prepare("DELETE FROM clan_access WHERE clan=? AND kind='link'")
        .bind(clan)
        .run();
    },
    async list(token?: string) {
      const { results } = await db
        .prepare(
          preview +
            ` WHERE a.expires>? AND c.owner<>?
 AND ((a.kind='invite' AND a.account=?) OR (a.kind='link' AND a.token=?))
 AND NOT EXISTS(SELECT 1 FROM clan_access m WHERE m.clan=a.clan AND m.account=? AND (m.kind='member' OR m.expires=-1))
 ORDER BY a.expires DESC`,
        )
        .bind(Date.now(), account, account, token ?? "", account)
        .all();
      return results;
    },
    async decline(token: string) {
      await db
        .prepare(
          "DELETE FROM clan_access WHERE token=? AND kind='invite' AND account=?",
        )
        .bind(token, account)
        .run();
    },
    async accept(token: string) {
      const marker = crypto.randomUUID();
      // The insert and revision bump share a transaction with a one-use marker.
      const [joined] = await db.batch([
        db
          .prepare(
            `INSERT INTO clan_access(clan,account,kind,token,expires)
 SELECT a.clan,?,'member',?,0 FROM clan_access a
 JOIN resources c ON c.collection='clans' AND c.id=a.clan
 WHERE a.token=? AND a.expires>? AND c.owner<>?
 AND (a.kind='link' OR (a.kind='invite' AND a.account=?))
 AND json_array_length(c.body,'$.members')+
 (SELECT count(*) FROM clan_access m WHERE m.clan=a.clan AND m.kind='member')<50
 ON CONFLICT(clan,account) DO UPDATE SET kind='member',token=excluded.token,expires=0
 WHERE clan_access.kind='invite' AND clan_access.expires>=0`,
          )
          .bind(account, marker, token, Date.now(), account, account),
        db
          .prepare(
            "UPDATE resources SET revision=revision+1 WHERE collection='clans' AND id=(SELECT clan FROM clan_access WHERE token=?)",
          )
          .bind(marker),
      ]);
      if (!joined.meta.changes)
        throw new Problem(
          409,
          "La invitación ya no está disponible, ya eres integrante o el clan está lleno.",
        );
    },
  };
}
