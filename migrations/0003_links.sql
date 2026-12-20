CREATE TABLE IF NOT EXISTS event_links (
 token TEXT PRIMARY KEY NOT NULL,
 owner TEXT NOT NULL,
 collection TEXT NOT NULL DEFAULT 'events' CHECK(collection='events'),
 event TEXT NOT NULL,
 UNIQUE(owner,event),
 FOREIGN KEY(owner,collection,event) REFERENCES resources(owner,collection,id) ON DELETE CASCADE
);
