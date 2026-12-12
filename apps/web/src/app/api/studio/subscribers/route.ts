import { requireAdminSession, studioOptions } from "@/lib/admin-auth";
import { pagination, studioError, studioJson } from "@/lib/http";
import { requireDatabase } from "@/lib/posts-repo";
import { listSubscribers, subscriberCounts, subscriberLocale } from "@/lib/studio-subscribers";

export { studioOptions as OPTIONS };

export async function GET(request: Request) {
  try {
    const { env } = await requireAdminSession(request);
    const db = requireDatabase(env);
    const url = new URL(request.url);
    const { limit, offset } = pagination(url);
    const locale = subscriberLocale(url);
    const [page, stats] = await Promise.all([listSubscribers(db, locale, limit, offset), subscriberCounts(db)]);
    return studioJson({ subscribers: page.results, ...stats });
  } catch (error) { return studioError(error); }
}
