import { routing } from "@/i18n/routing";

export type Locale = (typeof routing.locales)[number];

export const SITE_ORIGIN = "https://vaultlan.com";

export function articlePath(locale: Locale, slug: string) {
  return `/${locale}/blog/${encodeURIComponent(slug)}`;
}

export function localizedPaths(path: string) {
  return {
    en: `/en${path}`,
    pt: `/pt${path}`,
    es: `/es${path}`,
    "x-default": `/en${path}`,
  };
}

export function articleAlternates(variants: { locale: Locale; slug: string }[]) {
  const languages: Record<string, string> = {};
  for (const { locale, slug } of variants) languages[locale] = articlePath(locale, slug);
  if (languages.en) languages["x-default"] = languages.en;
  return languages;
}
