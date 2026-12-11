CREATE TABLE posts (
    id TEXT PRIMARY KEY NOT NULL,
    translation_group_id TEXT NOT NULL,
    locale TEXT NOT NULL CHECK (locale IN ('en', 'pt', 'es')),
    slug TEXT NOT NULL,
    title TEXT NOT NULL,
    excerpt TEXT NOT NULL,
    content_json TEXT NOT NULL,
    content_html TEXT NOT NULL,
    cover_url TEXT,
    cover_alt TEXT,
    category TEXT NOT NULL CHECK (category IN ('productivity', 'security', 'guides', 'releases')),
    tags_json TEXT NOT NULL DEFAULT '[]',
    seo_title TEXT,
    seo_description TEXT,
    faq_json TEXT NOT NULL DEFAULT '[]',
    reading_time_min INTEGER NOT NULL DEFAULT 3 CHECK (reading_time_min > 0),
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'scheduled')),
    highlight_in_apps INTEGER NOT NULL DEFAULT 1 CHECK (highlight_in_apps IN (0, 1)),
    published_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (locale, slug),
    UNIQUE (translation_group_id, locale),
    CHECK (status = 'draft' OR published_at IS NOT NULL)
);

CREATE INDEX posts_publication_idx ON posts (status, locale, published_at DESC);

CREATE TABLE media_assets (
    id TEXT PRIMARY KEY NOT NULL,
    r2_key TEXT NOT NULL UNIQUE,
    public_url TEXT NOT NULL,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    width INTEGER,
    height INTEGER,
    alt_text TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE INDEX media_created_idx ON media_assets (created_at DESC);
