CREATE TABLE newsletter_subscribers (
    id TEXT PRIMARY KEY NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    locale TEXT NOT NULL CHECK (locale IN ('en', 'pt', 'es')),
    created_at TEXT NOT NULL
);
