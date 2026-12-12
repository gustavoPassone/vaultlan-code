import sanitizeHtml from "sanitize-html";
import { DomUtils, parseDocument } from "htmlparser2";
import { z } from "zod";
import { type VaultLanEnv } from "./cloudflare";
import { ApiError } from "./http";
import { safeEmbedUrl } from "./video";
import { articleAlternates, type Locale } from "./seo";
import { codeLanguages, readingStats } from "./writing";

export const locales = ["en", "pt", "es"] as const;
export const categories = ["productivity", "security", "guides", "releases"] as const;
export const statuses = ["draft", "published", "scheduled"] as const;
type Category = (typeof categories)[number];
type Status = (typeof statuses)[number];

export type PostSummary = {
  id: string;
  locale: Locale;
  slug: string;
  title: string;
  excerpt: string;
  cover_url: string | null;
  cover_alt: string | null;
  category: Category;
  published_at: string | null;
  updated_at: string;
};

export type Post = PostSummary & {
  translation_group_id: string;
  content_json: string;
  content_html: string;
  tags_json: string;
  seo_title: string | null;
  seo_description: string | null;
  faq_json: string;
  reading_time_min: number;
  status: Status;
  highlight_in_apps: 0 | 1;
  created_at: string;
};

export type StudioPost = Omit<Post, "content_json" | "content_html" | "tags_json" | "faq_json" | "reading_time_min" | "seo_title" | "seo_description">;
export type Translation = Pick<Post, "id" | "locale" | "translation_group_id" | "title">;

type PublishedSummary = PostSummary & { published_at: string };
type SitemapPost = Pick<Post, "translation_group_id" | "locale" | "slug" | "updated_at">;
type PageQuery = { limit: number; offset: number };
type PostFilter = { locale?: Locale; category?: Category; search?: string };

const utf8 = new TextEncoder();
const uuid = z.uuidv4();
const faqSchema = z.array(z.object({
  question: z.string().trim().min(1).max(250),
  answer: z.string().trim().min(1).max(2000),
})).max(30);

const coverUrl = z.string().max(2048).refine((value) => {
  if (/^\/api\/media\/posts\/\d{4}\/\d{2}\/[a-z0-9.-]+$/.test(value)) return true;
  if (!value.startsWith("https://")) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password && !!url.hostname;
  } catch {
    return false;
  }
});

const postSchema = z.strictObject({
  translation_group_id: uuid.optional(),
  locale: z.enum(locales),
  slug: z.string().min(1).max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().trim().min(1).refine((value) => utf8.encode(value).length <= 400),
  excerpt: z.string().trim().min(1).refine((value) => utf8.encode(value).length <= 2000),
  content_json: z.record(z.string(), z.unknown()),
  content_html: z.string().max(250_000),
  cover_url: coverUrl.nullish(),
  cover_alt: z.string().trim().max(250).nullish(),
  category: z.enum(categories),
  tags_json: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  seo_title: z.string().trim().max(160).nullish(),
  seo_description: z.string().trim().max(320).nullish(),
  faq_json: faqSchema.default([]),
  reading_time_min: z.number().int().min(1).max(600).default(3),
  status: z.enum(statuses).default("draft"),
  highlight_in_apps: z.union([z.boolean(), z.literal(0), z.literal(1)]).default(1),
  published_at: z.iso.datetime().refine((value) => Number.isFinite(Date.parse(value))).nullish(),
}).refine((post) => post.status !== "scheduled" || !!post.published_at);

type PostInput = z.infer<typeof postSchema>;

export function postId(id: string) {
  const parsed = uuid.safeParse(id);
  if (!parsed.success) throw new ApiError(400, "INVALID_ID");
  return parsed.data;
}

export function parsePostInput(value: unknown) {
  const parsed = postSchema.safeParse(value);
  if (!parsed.success) throw new ApiError(400, "INVALID_POST");
  return parsed.data;
}

export function postFaq(json: string) {
  try {
    const parsed = faqSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export function sanitizedContent(html: string) {
  return sanitizeHtml(html, {
    allowedTags: [
      "p", "h2", "h3", "h4", "strong", "em", "b", "i", "s", "a", "blockquote",
      "ol", "ul", "li", "pre", "code", "br", "hr", "figure", "figcaption", "img",
      "table", "thead", "tbody", "tr", "th", "td", "aside",
    ],
    allowedAttributes: {
      a: ["href", "title", "rel", "data-embed"],
      aside: ["data-callout", "data-vaultlan-cta"],
      img: ["src", "alt", "title", "loading", "decoding"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan"],
      code: ["class"],
    },
    allowedClasses: { code: codeLanguages.map((language) => "language-" + language) },
    allowedSchemes: ["https"],
    allowedSchemesByTag: { a: ["http", "https"] },
    allowProtocolRelative: false,
    nonTextTags: ["script", "style", "textarea", "option", "noscript", "template", "svg", "math", "iframe"],
    transformTags: {
      a(tagName, attribs) {
        const { href, title } = attribs;
        const url = attribs["data-embed"] === "video" && safeEmbedUrl(href);
        const allowed: Record<string, string> = { rel: "noopener noreferrer" };
        if (title) allowed.title = title;
        if (href) allowed.href = href;
        if (url) {
          allowed.href = url;
          allowed["data-embed"] = "video";
        }
        return { tagName, attribs: allowed };
      },
      img: sanitizeHtml.simpleTransform("img", { loading: "lazy", decoding: "async" }),
      aside(tagName, values) {
        const attribs: Record<string, string> = {};
        if (["tip", "warning", "danger", "note"].includes(values["data-callout"])) attribs["data-callout"] = values["data-callout"];
        if (["all", "windows", "android"].includes(values["data-vaultlan-cta"])) attribs["data-vaultlan-cta"] = values["data-vaultlan-cta"];
        return { tagName, attribs };
      },
    },
  });
}

export function requireDatabase(env: VaultLanEnv) {
  if (!env.DB) throw new ApiError(503, "D1_UNAVAILABLE");
  return env.DB;
}

function searchPattern(search?: string) {
  return search?.trim() ? "%" + search.trim().replace(/[\\%_]/g, "\\$&") + "%" : null;
}

export function listPublishedPosts(db: D1Database, query: PageQuery & PostFilter & { locale: Locale; excludeId?: string }) {
  return db.prepare(`
    SELECT id, locale, slug, title, excerpt, cover_url, cover_alt, category, published_at, updated_at
    FROM posts
    WHERE status IN ('published', 'scheduled') AND locale = ?1 AND published_at <= ?2
      AND (?3 IS NULL OR category = ?3)
      AND (?4 IS NULL OR title LIKE ?4 ESCAPE char(92) OR excerpt LIKE ?4 ESCAPE char(92))
      AND (?5 IS NULL OR id <> ?5)
    ORDER BY published_at DESC, id DESC
    LIMIT ?6 OFFSET ?7
  `).bind(
    query.locale, new Date().toISOString(), query.category ?? null,
    searchPattern(query.search), query.excludeId ?? null, query.limit, query.offset,
  ).all<PublishedSummary>();
}

export async function getPublishedPostBySlug(db: D1Database, locale: Locale, slug: string) {
  const now = new Date().toISOString();
  const post = await db.prepare(`
    SELECT * FROM posts
    WHERE status IN ('published', 'scheduled') AND published_at <= ? AND locale = ? AND slug = ?
  `).bind(now, locale, slug).first<Post>();
  if (!post) return null;

  const { results } = await db.prepare(`
    SELECT locale, slug FROM posts
    WHERE translation_group_id = ? AND status IN ('published', 'scheduled') AND published_at <= ?
  `).bind(post.translation_group_id, now).all<Pick<Post, "locale" | "slug">>();
  return { ...post, alternates: articleAlternates(results) };
}

export function getFeedPosts(db: D1Database, locale: Locale, limit = 15) {
  return db.prepare(`
    SELECT id, locale, slug, title, excerpt, cover_url, cover_alt, category, published_at, updated_at
    FROM posts
    WHERE status IN ('published', 'scheduled') AND locale = ? AND published_at <= ? AND highlight_in_apps = 1
    ORDER BY published_at DESC, id DESC
    LIMIT ?
  `).bind(locale, new Date().toISOString(), limit).all<PublishedSummary>();
}

export function listSitemapPosts(db: D1Database, limit: number) {
  return db.prepare(`
    SELECT translation_group_id, locale, slug, updated_at
    FROM posts
    WHERE status IN ('published', 'scheduled') AND published_at <= ?
    ORDER BY published_at DESC, id DESC
    LIMIT ?
  `).bind(new Date().toISOString(), limit).all<SitemapPost>();
}

export function listAllPostsForAdmin(db: D1Database, query: PageQuery & PostFilter & { status?: Status; group?: string }) {
  return db.prepare(`
    SELECT id, translation_group_id, locale, slug, title, excerpt, cover_url, cover_alt,
           category, status, highlight_in_apps, published_at, created_at, updated_at
    FROM posts
    WHERE (?1 IS NULL OR locale = ?1) AND (?2 IS NULL OR status = ?2)
      AND (?3 IS NULL OR category = ?3)
      AND (?4 IS NULL OR instr(lower(title), lower(?4)) > 0 OR instr(lower(excerpt), lower(?4)) > 0 OR instr(slug, lower(?4)) > 0)
      AND (?5 IS NULL OR translation_group_id = ?5)
    ORDER BY updated_at DESC, id DESC
    LIMIT ?6 OFFSET ?7
  `).bind(
    query.locale ?? null, query.status ?? null, query.category ?? null,
    query.search?.trim() || null, query.group ?? null, query.limit, query.offset,
  ).all<StudioPost>();
}

export async function listTranslations(db: D1Database, groups: string[]) {
  if (!groups.length) return [];
  const { results } = await db.prepare(
    "SELECT id, locale, translation_group_id, title FROM posts WHERE translation_group_id IN (SELECT value FROM json_each(?)) ORDER BY locale",
  ).bind(JSON.stringify(groups)).all<Translation>();
  return results;
}

export function postCounts(db: D1Database) {
  const now = new Date().toISOString();
  return db.prepare("SELECT COUNT(CASE WHEN status IN ('published','scheduled') AND published_at <= ? THEN 1 END) AS published, COUNT(CASE WHEN status = 'draft' THEN 1 END) AS drafts FROM posts")
    .bind(now).first<{ published: number; drafts: number }>();
}

export function getPostById(db: D1Database, id: string) {
  return db.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first<Post>();
}

export async function upsertPost(db: D1Database, input: PostInput, existing?: Post) {
  const id = existing?.id ?? crypto.randomUUID();
  const now = new Date().toISOString();
  const publishedAt = input.published_at ? new Date(input.published_at).toISOString() :
    input.status === "published" ? (existing?.status === "published" ? existing.published_at ?? now : now) : null;
  const html = sanitizedContent(input.content_html);
  const text = DomUtils.textContent(parseDocument(html.replace(/<\/(?:p|li|h[234]|pre|th|td|aside|figcaption|blockquote)>/gi, "$& ")));
  const { minutes } = readingStats(text);
  const fields = [
    input.translation_group_id ?? existing?.translation_group_id ?? crypto.randomUUID(),
    input.locale, input.slug, input.title, input.excerpt, JSON.stringify(input.content_json),
    html, input.cover_url ?? null, input.cover_alt ?? null,
    input.category, JSON.stringify(input.tags_json), input.seo_title ?? null, input.seo_description ?? null,
    JSON.stringify(input.faq_json), minutes, input.status,
    Number(input.highlight_in_apps), publishedAt, now,
  ];

  // Keep creation and update separate so a concurrent delete cannot recreate an article.
  try {
    return existing
      ? await db.prepare(`
          UPDATE posts SET translation_group_id = ?, locale = ?, slug = ?, title = ?,
            excerpt = ?, content_json = ?, content_html = ?, cover_url = ?, cover_alt = ?, category = ?,
            tags_json = ?, seo_title = ?, seo_description = ?, faq_json = ?, reading_time_min = ?,
            status = ?, highlight_in_apps = ?, published_at = ?, updated_at = ?
          WHERE id = ?
          RETURNING *
        `).bind(...fields, id).first<Post>()
      : await db.prepare(`
          INSERT INTO posts (
            translation_group_id, locale, slug, title, excerpt, content_json, content_html,
            cover_url, cover_alt, category, tags_json, seo_title, seo_description, faq_json,
            reading_time_min, status, highlight_in_apps, published_at, updated_at, id, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          RETURNING *
        `).bind(...fields, id, now).first<Post>();
  } catch (error) {
    const message = error instanceof Error ? `${error.message} ${error.cause ?? ""}` : "";
    if (message.includes("UNIQUE constraint failed: posts.")) throw new ApiError(409, "POST_CONFLICT");
    throw error;
  }
}

export async function deletePost(db: D1Database, id: string) {
  const result = await db.prepare("DELETE FROM posts WHERE id = ?").bind(id).run();
  return result.meta.changes > 0;
}
