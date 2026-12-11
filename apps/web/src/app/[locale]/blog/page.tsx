import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { listPublishedPosts } from "@/lib/posts-repo";
import { articlePath, localizedPaths } from "@/lib/seo";

export const dynamic = "force-dynamic";
const pageSize = 20;

export async function generateMetadata({ params }: PageProps<"/[locale]/blog">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "Blog" });
  return {
    title: t("title"),
    description: t("description"),
    alternates: { canonical: `/${locale}/blog`, languages: localizedPaths("/blog") },
  };
}

export default async function Blog({ params, searchParams }: PageProps<"/[locale]/blog">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const requestedPage = Number((await searchParams).page ?? "1");
  if (!Number.isSafeInteger(requestedPage) || requestedPage < 1 || requestedPage > 2500) notFound();
  const t = await getTranslations({ locale, namespace: "Blog" });
  const { DB } = await getCloudflareEnv();
  const posts = DB
    ? (await listPublishedPosts(DB, { locale, limit: pageSize + 1, offset: (requestedPage - 1) * pageSize })).results
    : [];
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  return (
    <main className="site-frame mx-auto py-12">
      <Link className="underline underline-offset-4" href={`/${locale}`}>{t("home")}</Link>
      <h1 className="mt-8">{t("title")}</h1>
      <p className="mt-3 text-ink-secondary">{t("description")}</p>
      {posts.length === 0 && <p className="mt-8">{t("empty")}</p>}
      <ul className="mt-8 max-w-2xl">
        {posts.slice(0, pageSize).map((post) => (
          <li className="border-t border-(--border-subtle) py-5" key={post.id}>
            <time className="text-sm text-ink-secondary" dateTime={post.published_at}>{date.format(new Date(post.published_at))}</time>
            <h2 className="mt-2 text-xl font-semibold">
              <Link className="underline underline-offset-4" href={articlePath(locale, post.slug)}>{post.title}</Link>
            </h2>
            <p className="mt-2 text-ink-secondary">{post.excerpt}</p>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-6">
        {requestedPage > 1 && <Link className="underline" href={`?page=${requestedPage - 1}`}>{t("previous")}</Link>}
        {posts.length > pageSize && <Link className="underline" href={`?page=${requestedPage + 1}`}>{t("next")}</Link>}
      </div>
    </main>
  );
}
