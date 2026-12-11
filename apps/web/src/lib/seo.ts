import { routing } from "@/i18n/routing";
import { site } from "@/config/site";

export type Locale = (typeof routing.locales)[number];

export const SITE_ORIGIN = site.origin;

export function pageAlternates(locale: Locale, path = "") {
  return { canonical: `/${locale}${path}`, languages: localizedPaths(path) };
}

export function breadcrumb(items: { label: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(({ label, path }, index) => ({
      "@type": "ListItem", position: index + 1, name: label, item: SITE_ORIGIN + path,
    })),
  };
}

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
