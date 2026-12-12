import { requireAdminSession, studioOptions } from "@/lib/admin-auth";
import { studioError, studioJson } from "@/lib/http";
import { requireDatabase, upsertPost } from "@/lib/posts-repo";
import { revalidatePublication } from "@/lib/studio-invalidation";
import { postsQuery, readPost, studioPostPage } from "@/lib/studio-posts";

export { studioOptions as OPTIONS };

export async function GET(request: Request) {
  try {
    const { env } = await requireAdminSession(request);
    return studioJson(await studioPostPage(requireDatabase(env), postsQuery(new URL(request.url))));
  } catch (error) {
    return studioError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { env } = await requireAdminSession(request);
    const post = await upsertPost(requireDatabase(env), await readPost(request));
    if (post && post.status !== "draft") revalidatePublication(post);
    return studioJson({ post }, 201);
  } catch (error) {
    return studioError(error);
  }
}
