import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { cache } from "react";
import { routing } from "@/i18n/routing";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getPublishedPostBySlug, postFaq } from "@/lib/posts-repo";
import { articlePath } from "@/lib/seo";

export const dynamic = "force-dynamic";
type Props = PageProps<"/[locale]/blog/[slug]">;

const getArticle = cache(async (locale: string, slug: string) => {
  if (!hasLocale(routing.locales, locale)) notFound();
  const { DB } = await getCloudflareEnv();
  const post = DB && await getPublishedPostBySlug(DB, locale, slug);
  if (!post) notFound();
  return post;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const post = await getArticle(locale, slug);
  const canonical = articlePath(post.locale, slug);
  const title = post.seo_title || post.title;
  const description = post.seo_description || post.excerpt;
  return {
    title,
    description,
    alternates: { canonical, languages: post.alternates },
    openGraph: {
      type: "article", url: canonical, title, description,
      publishedTime: post.published_at ?? undefined,
      images: post.cover_url ? [{ url: post.cover_url, alt: post.cover_alt ?? "" }] : undefined,
    },
  };
}

export default async function Article({ params }: Props) {
  const { locale, slug } = await params;
  const post = await getArticle(locale, slug);
  const t = await getTranslations({ locale: post.locale, namespace: "Blog" });
  const date = new Intl.DateTimeFormat(post.locale, { dateStyle: "long", timeZone: "UTC" });
  const faq = postFaq(post.faq_json);
  const structuredFaq = faq.length > 0 ? {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map(({ question, answer }) => ({
      "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  } : null;
  return (
    <main className="site-frame mx-auto py-12">
      <Link className="underline underline-offset-4" href={`/${post.locale}/blog`}>{t("title")}</Link>
      <article className="mt-8">
        {post.published_at && (
          <time className="text-sm text-ink-secondary" dateTime={post.published_at}>{date.format(new Date(post.published_at))}</time>
        )}
        <h1 className="mt-3 max-w-3xl text-4xl sm:text-5xl">{post.title}</h1>
        <p className="mt-4 max-w-2xl text-lg text-ink-secondary">{post.excerpt}</p>
        <div className="prose article-content mt-8" dangerouslySetInnerHTML={{ __html: post.content_html }} />
        {structuredFaq && (
          <section className="prose mt-10">
            <h2 className="text-2xl font-semibold">{t("faq")}</h2>
            {faq.map(({ question, answer }, index) => (
              <div className="mt-4" key={index}>
                <h3 className="font-semibold">{question}</h3>
                <p>{answer}</p>
              </div>
            ))}
            <script type="application/ld+json" dangerouslySetInnerHTML={{
              __html: JSON.stringify(structuredFaq).replace(/</g, "\\u003c"),
            }} />
          </section>
        )}
      </article>
    </main>
  );
}
