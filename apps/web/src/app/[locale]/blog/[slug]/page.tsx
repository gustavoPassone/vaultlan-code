import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowDownToLine, ChevronDown } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { cache } from "react";
import { AdSlot } from "@/components/ads";
import { ArticleBody } from "@/components/article-body";
import { JsonLd } from "@/components/json-ld";
import { Newsletter } from "@/components/newsletter";
import { PostList } from "@/components/post-list";
import { SiteShell } from "@/components/site-shell";
import { VaultButton } from "@/components/ui/VaultButton";
import { site } from "@/config/site";
import { routing } from "@/i18n/routing";
import { articleContent } from "@/lib/article-content";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getPublishedPostBySlug, listPublishedPosts, postFaq } from "@/lib/posts-repo";
import { articlePath, breadcrumb } from "@/lib/seo";

export const dynamic = "force-dynamic";
type Props = PageProps<"/[locale]/blog/[slug]">;

const getArticle = cache(async (locale: string, slug: string) => {
  if (!hasLocale(routing.locales, locale)) notFound();
  const { DB } = await getCloudflareEnv();
  const post = DB && await getPublishedPostBySlug(DB, locale, slug);
  if (!post || !DB) notFound();
  return { post, DB };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const { post } = await getArticle(locale, slug);
  const canonical = articlePath(post.locale, slug);
  const title = post.seo_title || post.title;
  const description = post.seo_description || post.excerpt;
  return {
    title,
    description,
    alternates: { canonical, languages: post.alternates },
    openGraph: {
      type: "article", url: canonical, title, description, siteName: site.name,
      publishedTime: post.published_at ?? undefined, modifiedTime: post.updated_at,
      images: post.cover_url ? [{ url: post.cover_url, alt: post.cover_alt ?? "" }] : undefined,
    },
  };
}

export default async function Article({ params }: Props) {
  const { locale, slug } = await params;
  const { post, DB } = await getArticle(locale, slug);
  const t = await getTranslations({ locale: post.locale, namespace: "Blog" });
  const date = new Intl.DateTimeFormat(post.locale, { dateStyle: "long", timeZone: "UTC" });
  const faq = postFaq(post.faq_json);
  const content = articleContent(post.content_html);
  const related = (await listPublishedPosts(DB, {
    locale: post.locale, category: post.category, excludeId: post.id, limit: 3, offset: 0,
  }).catch(() => null))?.results ?? [];
  const base = "/" + post.locale;
  const path = "/blog/" + encodeURIComponent(post.slug);
  const index = <>
    {content.sections.map((section) => <a key={section.id} href={"#" + section.id} data-depth={section.level}>{section.text}</a>)}
    {!!faq.length && <a href="#faq">{t("faq")}</a>}
  </>;
  const faqData = faq.length ? {
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: faq.map(({ question, answer }) => ({
      "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  } : null;

  return <SiteShell locale={post.locale} path={path} languages={post.alternates}>
    <JsonLd data={{
      "@context": "https://schema.org", "@type": "Article",
      headline: post.title, description: post.excerpt, inLanguage: post.locale,
      mainEntityOfPage: site.origin + base + path, datePublished: post.published_at, dateModified: post.updated_at,
      image: post.cover_url ? new URL(post.cover_url, site.origin).href : undefined,
      author: { "@type": "Organization", name: site.name, url: site.origin },
      publisher: { "@type": "Organization", name: site.name, url: site.origin },
    }} />
    <JsonLd data={breadcrumb([{ label: site.name, path: base }, { label: t("title"), path: base + "/blog" },
      { label: post.title, path: base + path }])} />
    {faqData && <JsonLd data={faqData} />}
    <div className="site-frame reader-grid blog-reader">
      <nav className="reader-nav article-index" aria-label={t("onPage")}>
        <Link className="reader-nav-title" href={base + "/blog"}>{t("title")}</Link>
        {(content.sections.length || faq.length) ? <p>{t("onPage")}</p> : null}
        {index}
      </nav>
      <article>
        <header className="page-heading article-heading">
          <div className="post-meta"><Link href={base + "/blog?category=" + post.category}>{t("categories." + post.category)}</Link>
            {post.published_at && <time dateTime={post.published_at}>{date.format(new Date(post.published_at))}</time>}
            <span>{t("readTime", { minutes: post.reading_time_min })}</span>
          </div>
          <h1>{post.title}</h1>
          <p>{post.excerpt}</p>
        </header>
        {(content.sections.length > 0 || faq.length > 0) && <details className="mobile-index">
          <summary>{t("onPage")}<ChevronDown size={17} strokeWidth={1.75} aria-hidden /></summary>
          <nav className="reader-nav" aria-label={t("onPage")}>{index}</nav>
        </details>}
        {post.cover_url && <div className="article-cover"><Image src={post.cover_url} alt={post.cover_alt ?? ""} fill unoptimized sizes="(max-width: 760px) 92vw, 760px" /></div>}
        <AdSlot slot="blog_article_top" />
        <ArticleBody content={content} locale={post.locale} />
        <aside className="panel reader-cta">
          <h2>{t("downloadTitle")}</h2><p>{t("downloadDescription")}</p>
          <VaultButton variant="primary" href={base + "/download"}><ArrowDownToLine size={17} strokeWidth={1.75} aria-hidden />{t("download")}</VaultButton>
        </aside>
        {!!faq.length && <section id="faq" className="faq">
          <h2>{t("faq")}</h2>
          {faq.map(({ question, answer }, index) => <details key={index}>
            <summary>{question}<ChevronDown size={18} strokeWidth={1.75} aria-hidden /></summary>
            <p>{answer}</p>
          </details>)}
        </section>}
        <AdSlot slot="blog_article_bottom" />
        <Newsletter locale={post.locale} />
      </article>
    </div>
    {!!related.length && <section className="site-frame section-block related-posts">
      <h2>{t("related")}</h2>
      <PostList locale={post.locale} posts={related} />
    </section>}
  </SiteShell>;
}
