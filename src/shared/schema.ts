import createResources from "../../migrations/0002_resources.sql";

import createLinks from "../../migrations/0003_links.sql";
import publicId from "../../migrations/0004_public_id.sql";
import publicList from "../../migrations/0005_public_list.sql";
import usernames from "../../migrations/0006_usernames.sql";
import access from "../../migrations/0007_clan_access.sql";
import accountIndex from "../../migrations/0008_access_account.sql";
const objects = [
  ["resources", createResources],
  ["event_links", createLinks],
  ["public_id", publicId],
  ["public_list", publicList],
  ["profile_username", usernames],
  ["clan_access", access],
  ["access_account", accountIndex],
] as const;
let initialized = false;
export async function ensureResources(db: D1Database, probe = false) {
  if (initialized && !probe) return;
  const { results } = await db
    .prepare(
      "SELECT name FROM sqlite_master WHERE name IN ('resources','event_links','public_id','public_list','profile_username','clan_access','access_account')",
    )
    .all<{ name: string }>();

  for (const [name, sql] of objects)
    if (!results.some((r) => r.name === name))
      await db.prepare(sql.trim()).run();
  initialized = true;
}
