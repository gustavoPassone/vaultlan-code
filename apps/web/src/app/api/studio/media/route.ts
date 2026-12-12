import { requireAdminSession, studioOptions } from "@/lib/admin-auth";
import { isLoopback, pagination, studioError, studioJson } from "@/lib/http";
import { listMedia, mediaBaseUrl, mediaStats, readImageUpload, requireBucket, saveMedia } from "@/lib/media-repo";
import { requireDatabase } from "@/lib/posts-repo";

export { studioOptions as OPTIONS };

export async function GET(request: Request) {
  try {
    const { env } = await requireAdminSession(request);
    const { limit, offset } = pagination(new URL(request.url));
    const db = requireDatabase(env);
    const [{ results }, stats] = await Promise.all([listMedia(db, limit, offset), mediaStats(db)]);
    return studioJson({ media: results, ...stats });
  } catch (error) {
    return studioError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { env } = await requireAdminSession(request);
    const media = await saveMedia(
      requireDatabase(env),
      requireBucket(env),
      mediaBaseUrl(env, isLoopback(new URL(request.url))),
      await readImageUpload(request),
    );
    return studioJson({ media }, 201);
  } catch (error) {
    return studioError(error);
  }
}
