import { requireAdminSession, studioOptions } from "@/lib/admin-auth";
import { studioError } from "@/lib/http";
import { requireDatabase } from "@/lib/posts-repo";
import { subscriberLocale, subscribersCsv } from "@/lib/studio-subscribers";

export { studioOptions as OPTIONS };

export async function GET(request: Request) {
  try {
    const { env } = await requireAdminSession(request);
    const locale = subscriberLocale(new URL(request.url));
    return new Response(subscribersCsv(requireDatabase(env), locale), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="vaultlan-subscribers.csv"',
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) { return studioError(error); }
}
