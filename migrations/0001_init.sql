CREATE TABLE sessions (
 digest TEXT PRIMARY KEY,
 owner TEXT NOT NULL UNIQUE,
 expires INTEGER NOT NULL
);
CREATE TABLE documents (
 owner TEXT NOT NULL REFERENCES sessions(owner) ON DELETE CASCADE,
 collection TEXT NOT NULL CHECK(collection IN ('events','clans')),
 id TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1,
 body TEXT NOT NULL CHECK(json_valid(body)),
 PRIMARY KEY(owner,collection,id)
);
