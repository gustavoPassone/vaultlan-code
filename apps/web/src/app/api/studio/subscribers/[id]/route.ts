import { requireAdminSession, studioOptions } from "@/lib/admin-auth";
import { ApiError, studioError } from "@/lib/http";
import { postId, requireDatabase } from "@/lib/posts-repo";
import { deleteSubscriber } from "@/lib/studio-subscribers";

export { studioOptions as OPTIONS };

export async function DELETE(request: Request, context: RouteContext<"/api/studio/subscribers/[id]">) {
  try {
    const { env } = await requireAdminSession(request);
    if (!await deleteSubscriber(requireDatabase(env), postId((await context.params).id))) {
      throw new ApiError(404, "SUBSCRIBER_NOT_FOUND");
    }
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return studioError(error); }
}
