import createResources from "../../migrations/0002_resources.sql";

import createLinks from "../../migrations/0003_links.sql";
const tables = [
  ["resources", createResources],
  ["event_links", createLinks],
] as const;
let initialized = false;
export async function ensureResources(db: D1Database, probe = false) {
  if (initialized && !probe) return;
  const { results } = await db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('resources','event_links')",
    )
    .all<{ name: string }>();
  for (const [name, sql] of tables)
    if (!results.some((r) => r.name === name))
      await db.prepare(sql.trim()).run();
  initialized = true;
}
