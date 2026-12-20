CREATE TABLE IF NOT EXISTS resources (
 owner TEXT NOT NULL,
 collection TEXT NOT NULL CHECK(collection IN ('events','clans','profiles')),
 id TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1,
 body TEXT NOT NULL CHECK(json_valid(body)),
 PRIMARY KEY(owner,collection,id)
);
