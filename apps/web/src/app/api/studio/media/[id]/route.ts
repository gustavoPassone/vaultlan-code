import { requireAdminSession, studioOptions } from "@/lib/admin-auth";
import { ApiError, studioError } from "@/lib/http";
import { deleteMedia, requireBucket } from "@/lib/media-repo";
import { postId, requireDatabase } from "@/lib/posts-repo";

export { studioOptions as OPTIONS };

export async function DELETE(request: Request, context: RouteContext<"/api/studio/media/[id]">) {
  try {
    const { env } = await requireAdminSession(request);
    const deleted = await deleteMedia(requireDatabase(env), requireBucket(env), postId((await context.params).id));
    if (!deleted) throw new ApiError(404, "MEDIA_NOT_FOUND");
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return studioError(error);
  }
}
