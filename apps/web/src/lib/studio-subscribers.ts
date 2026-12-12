import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { ApiError } from "./http";
import type { Locale } from "./seo";

export type Subscriber = { id: string; email: string; locale: Locale; created_at: string };

export function subscriberLocale(url: URL) {
  const value = url.searchParams.get("locale");
  if (value === null) return null;
  if (!hasLocale(routing.locales, value)) throw new ApiError(400, "INVALID_LOCALE");
  return value;
}

export function listSubscribers(db: D1Database, locale: Locale | null, limit: number, offset: number) {
  return db.prepare("SELECT id,email,locale,created_at FROM newsletter_subscribers WHERE (?1 IS NULL OR locale = ?1) ORDER BY created_at DESC, id DESC LIMIT ?2 OFFSET ?3")
    .bind(locale, limit, offset).all<Subscriber>();
}

export async function subscriberCounts(db: D1Database) {
  const { results } = await db.prepare("SELECT locale,COUNT(*) AS count FROM newsletter_subscribers GROUP BY locale").all<{ locale: Locale; count: number }>();
  const locales = { en: 0, pt: 0, es: 0 };
  for (const { locale, count } of results) locales[locale] = count;
  return { locales, total: locales.en + locales.pt + locales.es };
}

export async function deleteSubscriber(db: D1Database, id: string) {
  const result = await db.prepare("DELETE FROM newsletter_subscribers WHERE id = ?").bind(id).run();
  return result.meta.changes > 0;
}

function csvEscape(value: string) {
  const safe = /^[\s\u0000-\u001f]*[=+\-@]/.test(value) || /^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export function subscribersCsv(db: D1Database, locale: Locale | null) {
  let cursor = "";
  const encoder = new TextEncoder();
  const statement = db.prepare("SELECT id,email,locale,created_at FROM newsletter_subscribers WHERE id > ?1 AND (?2 IS NULL OR locale = ?2) ORDER BY id LIMIT 250");
  return new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(encoder.encode("email,locale,created_at\r\n")); },
    async pull(controller) {
      const { results } = await statement.bind(cursor, locale).all<Subscriber>();
      if (!results.length) { controller.close(); return; }
      cursor = results[results.length - 1].id;
      controller.enqueue(encoder.encode(results.map((row) => [row.email, row.locale, row.created_at].map(csvEscape).join(",")).join("\r\n") + "\r\n"));
      if (results.length < 250) controller.close();
    },
  });
}
