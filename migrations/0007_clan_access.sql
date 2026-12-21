CREATE TABLE IF NOT EXISTS clan_access (
 clan TEXT NOT NULL,
 account TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('invite','member','link')),
 token TEXT NOT NULL UNIQUE,
 expires INTEGER NOT NULL,
 PRIMARY KEY(clan,account)
);
