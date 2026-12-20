import createResources from "../../migrations/0002_resources.sql";

// Fresh Workers Builds deployments can start with an empty D1 binding.
// Only bootstrap this additive table. Future migrations run separately.
let initialized = false;
export async function ensureResources(db: D1Database, probe = false) {
  if (initialized && !probe) return;
  const exists = await db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='resources'",
    )
    .first();
  if (!exists) await db.prepare(createResources.trim()).run();
  initialized = true;
}
