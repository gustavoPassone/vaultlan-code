import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Search } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { AdSlot } from "@/components/ads";
import { PostList } from "@/components/post-list";
import { SiteShell } from "@/components/site-shell";
import { routing } from "@/i18n/routing";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { categories, listPublishedPosts } from "@/lib/posts-repo";
import { pageAlternates } from "@/lib/seo";

export const dynamic = "force-dynamic";
const pageSize = 10;
const path = "/blog";

export async function generateMetadata({ params }: PageProps<"/[locale]/blog">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "Blog" });
  return { title: t("title"), description: t("description"), alternates: pageAlternates(locale, path) };
}

export default async function Blog({ params, searchParams }: PageProps<"/[locale]/blog">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const query = await searchParams;
  const category = categories.find((candidate) => candidate === query.category);
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 120) : "";
  const page = typeof query.page === "string" && /^\d{1,4}$/.test(query.page) ? Math.max(1, Number(query.page)) : 1;
  const t = await getTranslations({ locale, namespace: "Blog" });
  const { DB } = await getCloudflareEnv();
  const posts = DB
    ? (await listPublishedPosts(DB, { locale, category, search, limit: pageSize + 1, offset: (page - 1) * pageSize }).catch(() => null))?.results ?? []
    : [];
  const base = "/" + locale + path;
  const link = (filter?: string, requested = 1) => {
    const values = new URLSearchParams();
    if (filter) values.set("category", filter);
    if (search) values.set("q", search);
    if (requested > 1) values.set("page", String(requested));
    return values.size ? base + "?" + values : base;
  };

  return <SiteShell locale={locale} path={path}>
    <div className="site-frame page-stack">
      <header className="page-heading"><h1>{t("title")}</h1><p>{t("description")}</p></header>
      <div className="blog-controls">
        <nav className="filters" aria-label={t("filter")}>
          <Link href={link()} aria-current={!category ? "page" : undefined}>{t("all")}</Link>
          {categories.map((item) => <Link key={item} href={link(item)} aria-current={category === item ? "page" : undefined}>
            {t("categories." + item)}
          </Link>)}
        </nav>
        <form action={base} className="blog-search">
          {category && <input type="hidden" name="category" value={category} />}
          <label className="search-field">
            <Search size={18} strokeWidth={1.75} aria-hidden />
            <span className="sr-only">{t("search")}</span>
            <input type="search" name="q" defaultValue={search} maxLength={120} placeholder={t("search")} />
          </label>
          <button className="button" type="submit">{t("searchButton")}</button>
        </form>
      </div>
      {posts.length === 0 && (category || search) ? <div className="empty-state">
        <p>{t("noResults")}</p><Link className="text-link" href={base}>{t("clearFilters")}</Link>
      </div> : <PostList locale={locale} posts={posts.slice(0, pageSize)} featured={page === 1 && !category && !search} titleLevel="h2" />}
      <AdSlot slot="blog_index_inline" />
      {(page > 1 || posts.length > pageSize) && <nav className="alternative-links" aria-label={t("pagination")}>
        {page > 1 && <Link className="button" href={link(category, page - 1)} rel="prev">{t("previous")}</Link>}
        {posts.length > pageSize && <Link className="button" href={link(category, page + 1)} rel="next">{t("next")}</Link>}
      </nav>}
    </div>
  </SiteShell>;
}
