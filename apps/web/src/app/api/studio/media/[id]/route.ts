import { z } from "zod";
import { requireAdminSession, studioOptions } from "@/lib/admin-auth";
import { ApiError, readBody, studioError, studioJson } from "@/lib/http";
import { deleteMedia, requireBucket, updateMediaAlt } from "@/lib/media-repo";
import { postId, requireDatabase } from "@/lib/posts-repo";
import { revalidatePublication } from "@/lib/studio-invalidation";

export { studioOptions as OPTIONS };

export async function PATCH(request: Request, context: RouteContext<"/api/studio/media/[id]">) {
  try {
    const { env } = await requireAdminSession(request);
    const body = await readBody(request, "application/json", 4096);
    const fields = z.strictObject({ alt_text: z.string().trim().max(250) }).safeParse(await body.json().catch(() => null));
    if (!fields.success) throw new ApiError(400, "INVALID_IMAGE_METADATA");
    const media = await updateMediaAlt(requireDatabase(env), postId((await context.params).id), fields.data.alt_text);
    if (!media) throw new ApiError(404, "MEDIA_NOT_FOUND");
    return studioJson({ media });
  } catch (error) { return studioError(error); }
}

export async function DELETE(request: Request, context: RouteContext<"/api/studio/media/[id]">) {
  try {
    const { env } = await requireAdminSession(request);
    const force = new URL(request.url).searchParams.get("force") === "true";
    const result = await deleteMedia(requireDatabase(env), requireBucket(env), postId((await context.params).id), force);
    if (result === "missing") throw new ApiError(404, "MEDIA_NOT_FOUND");
    if (result === "in-use") throw new ApiError(409, "MEDIA_IN_USE");
    if (force) revalidatePublication();
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return studioError(error);
  }
}
