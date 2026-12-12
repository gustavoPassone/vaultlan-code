import { requireAdminSession, studioOptions } from "@/lib/admin-auth";
import { ApiError, studioError, studioJson } from "@/lib/http";
import { deletePost, getPostById, postId, requireDatabase, upsertPost } from "@/lib/posts-repo";
import { readPost } from "@/lib/studio-posts";
import { revalidatePublication } from "@/lib/studio-invalidation";

type Context = RouteContext<"/api/studio/posts/[id]">;
export { studioOptions as OPTIONS };

export async function GET(request: Request, context: Context) {
  try {
    const { env } = await requireAdminSession(request);
    const post = await getPostById(requireDatabase(env), postId((await context.params).id));
    if (!post) throw new ApiError(404, "POST_NOT_FOUND");
    return studioJson({ post });
  } catch (error) {
    return studioError(error);
  }
}

export async function PUT(request: Request, context: Context) {
  try {
    const { env } = await requireAdminSession(request);
    const db = requireDatabase(env);
    const existing = await getPostById(db, postId((await context.params).id));
    if (!existing) throw new ApiError(404, "POST_NOT_FOUND");
    const post = await upsertPost(db, await readPost(request), existing);
    if (!post) throw new ApiError(404, "POST_NOT_FOUND");
    if (existing.status !== "draft" || post.status !== "draft") revalidatePublication(existing, post);
    return studioJson({ post });
  } catch (error) {
    return studioError(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    const { env } = await requireAdminSession(request);
    const db = requireDatabase(env);
    const id = postId((await context.params).id);
    const post = await getPostById(db, id);
    if (!post || !await deletePost(db, id)) throw new ApiError(404, "POST_NOT_FOUND");
    if (post.status !== "draft") revalidatePublication(post);
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return studioError(error);
  }
}
