import { requireAdminSession, studioOptions } from "@/lib/admin-auth";
import { studioError, studioJson } from "@/lib/http";
import { listAllPostsForAdmin, requireDatabase, upsertPost } from "@/lib/posts-repo";
import { postsQuery, readPost } from "@/lib/studio-posts";

export { studioOptions as OPTIONS };

export async function GET(request: Request) {
  try {
    const { env } = await requireAdminSession(request);
    const { results } = await listAllPostsForAdmin(requireDatabase(env), postsQuery(new URL(request.url)));
    return studioJson({ posts: results });
  } catch (error) {
    return studioError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { env } = await requireAdminSession(request);
    const post = await upsertPost(requireDatabase(env), await readPost(request));
    return studioJson({ post }, 201);
  } catch (error) {
    return studioError(error);
  }
}
