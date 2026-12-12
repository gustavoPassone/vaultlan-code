import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, BookOpenText, CalendarClock, ShieldCheck, Workflow } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { PostSummary } from "@/lib/posts-repo";
import { articlePath, type Locale } from "@/lib/seo";

const categoryIcons = {
  productivity: Workflow,
  security: ShieldCheck,
  guides: BookOpenText,
  releases: CalendarClock,
};

export async function PostList({
  locale,
  posts,
  featured = false,
  titleLevel = "h3",
}: {
  locale: Locale;
  posts: PostSummary[];
  featured?: boolean;
  titleLevel?: "h2" | "h3";
}) {
  const t = await getTranslations({ locale, namespace: "Blog" });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const Heading = titleLevel;

  if (!posts.length) return <p className="empty-state">{t("empty")}</p>;

  const lead = featured ? posts[0] : null;
  const rest = featured ? posts.slice(1) : posts;
  const LeadIcon = lead ? categoryIcons[lead.category] : null;

  return (
    <div>
      {lead && (
        <article className="featured-editorial">
          <Link href={articlePath(locale, lead.slug)} className="featured-editorial-cover" tabIndex={-1} aria-hidden>
            {lead.cover_url ? (
              <Image
                src={lead.cover_url}
                alt={lead.cover_alt ?? ""}
                fill
                unoptimized
                sizes="(min-width: 900px) 520px, 100vw"
              />
            ) : (
              LeadIcon && <LeadIcon size={36} strokeWidth={1.75} aria-hidden />
            )}
          </Link>
          <div className="featured-editorial-body">
            <div className="post-meta">
              <span>{t("categories." + lead.category)}</span>
              {lead.published_at && (
                <time dateTime={lead.published_at}>{date.format(new Date(lead.published_at))}</time>
              )}
            </div>
            <Heading className="post-title">
              <Link href={articlePath(locale, lead.slug)}>{lead.title}</Link>
            </Heading>
            <p>{lead.excerpt}</p>
            <Link href={articlePath(locale, lead.slug)} className="text-link" style={{ marginTop: "1rem" }}>
              {t("readArticle")}
              <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden />
            </Link>
          </div>
        </article>
      )}

      {rest.length > 0 && (
        <div className="editorial-post-list">
          {rest.map((post) => (
            <article key={post.id} className="editorial-post-row">
              <div>
                <div className="post-meta">
                  <span>{t("categories." + post.category)}</span>
                  {post.published_at && (
                    <time dateTime={post.published_at}>{date.format(new Date(post.published_at))}</time>
                  )}
                </div>
                <Heading className="post-title">
                  <Link href={articlePath(locale, post.slug)}>{post.title}</Link>
                </Heading>
                <p>{post.excerpt}</p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                {post.cover_url && (
                  <div className="editorial-post-thumb" aria-hidden>
                    <Image
                      src={post.cover_url}
                      alt={post.cover_alt ?? ""}
                      fill
                      unoptimized
                      sizes="120px"
                    />
                  </div>
                )}
                <ArrowUpRight size={18} strokeWidth={1.75} className="post-arrow" aria-hidden />
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
