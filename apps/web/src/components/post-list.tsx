import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, BookOpenText, CalendarClock, ShieldCheck, Workflow } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { PostSummary } from "@/lib/posts-repo";
import { articlePath, type Locale } from "@/lib/seo";

const categoryIcons = { productivity: Workflow, security: ShieldCheck, guides: BookOpenText, releases: CalendarClock };

export async function PostList({ locale, posts, featured = false, titleLevel = "h3" }: {
  locale: Locale; posts: PostSummary[]; featured?: boolean; titleLevel?: "h2" | "h3";
}) {
  const t = await getTranslations({ locale, namespace: "Blog" });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const Heading = titleLevel;

  if (!posts.length) return <p className="empty-state">{t("empty")}</p>;
  return <div className="post-grid">
    {posts.map((post, index) => {
      const CategoryIcon = categoryIcons[post.category];
      const classes = ["post-card", featured && index === 0 && "featured-post", !post.cover_url && "coverless-post"];
      return <article key={post.id} className={classes.filter(Boolean).join(" ")}>
      <div className="post-cover">
        {post.cover_url
          ? <Image src={post.cover_url} alt={post.cover_alt ?? ""} fill unoptimized sizes="(min-width: 900px) 420px, 100vw" />
          : <CategoryIcon size={29} strokeWidth={1.75} aria-hidden />}
      </div>
      <div className="post-card-body">
        <div className="post-meta">
          <span>{t("categories." + post.category)}</span>
          {post.published_at && <time dateTime={post.published_at}>{date.format(new Date(post.published_at))}</time>}
        </div>
        <Heading className="post-title"><Link href={articlePath(locale, post.slug)}>{post.title}<ArrowUpRight size={17} strokeWidth={1.75} aria-hidden /></Link></Heading>
        <p>{post.excerpt}</p>
      </div>
      </article>;
    })}
  </div>;
}
