import { getCloudflareEnv } from "@/lib/cloudflare";
import { getFeedPosts, type PostSummary } from "@/lib/posts-repo";
import { articlePath, SITE_ORIGIN } from "@/lib/seo";

const feedCategories: Record<PostSummary["category"], string> = {
  productivity: "Productivity",
  security: "Security",
  guides: "Windows & Android",
  releases: "Updates",
};

export async function GET(request: Request) {
  const lang = new URL(request.url).searchParams.get("lang")?.toLowerCase();
  const locale = lang === "pt" || lang === "pt-br" ? "pt" : lang === "es" ? "es" : "en";
  const cors = { "Access-Control-Allow-Origin": "*" };

  try {
    const { DB } = await getCloudflareEnv();
    if (!DB) throw new Error("D1_UNAVAILABLE");
    const { results } = await getFeedPosts(DB, locale);
    return Response.json({
      updatedAt: new Date().toISOString(),
      latestPostId: results[0]?.id ?? null,
      posts: results.map((post) => ({
        id: post.id,
        title: post.title,
        excerpt: post.excerpt,
        category: feedCategories[post.category],
        publishedAt: post.published_at,
        url: SITE_ORIGIN + articlePath(post.locale, post.slug),
        coverUrl: post.cover_url && new URL(post.cover_url, SITE_ORIGIN).href,
      })),
    }, {
      headers: {
        ...cors,
        "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch {
    return Response.json({ error: "FEED_UNAVAILABLE" }, {
      status: 503, headers: { ...cors, "Cache-Control": "no-store" },
    });
  }
}
