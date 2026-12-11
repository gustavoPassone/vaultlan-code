import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { guides } from "@/config/guides";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { listSitemapPosts } from "@/lib/posts-repo";
import { articleAlternates, articlePath, localizedPaths, SITE_ORIGIN, type Locale } from "@/lib/seo";

export const dynamic = "force-dynamic";

function absoluteLanguages(paths: Record<string, string>) {
  return Object.fromEntries(Object.entries(paths).map(([lang, path]) => [lang, SITE_ORIGIN + path]));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = ["", "/blog", "/docs", "/download", "/privacy", "/terms", "/about", "/contact", "/newsletter",
    ...guides.map(({ slug }) => "/docs/" + slug)].flatMap((path) => {
    const alternates = { languages: absoluteLanguages(localizedPaths(path)) };
    return routing.locales.map((locale) => ({ url: `${SITE_ORIGIN}/${locale}${path}`, alternates }));
  });
  const { DB } = await getCloudflareEnv();
  if (!DB) return pages;

  const { results } = await listSitemapPosts(DB, 50_000 - pages.length).catch(() => ({ results: [] }));
  const groups = new Map<string, { locale: Locale; slug: string }[]>();
  for (const { translation_group_id, locale, slug } of results) {
    const group = groups.get(translation_group_id) ?? [];
    group.push({ locale, slug });
    groups.set(translation_group_id, group);
  }

  return [...pages, ...results.map((post) => ({
    url: SITE_ORIGIN + articlePath(post.locale, post.slug),
    lastModified: post.updated_at,
    alternates: {
      languages: absoluteLanguages(articleAlternates(groups.get(post.translation_group_id) ?? [])),
    },
  }))];
}
