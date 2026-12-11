import { z } from "zod";
import { site } from "@/config/site";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { ApiError, isLoopback, readBody } from "@/lib/http";
import { routing } from "@/i18n/routing";

const subscription = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  locale: z.enum(routing.locales),
  website: z.string().max(250).optional(),
});

function json(status: string, code: number) {
  return Response.json({ status }, { status: code, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  const source = origin ? URL.parse(origin) : null;
  // OpenNext can reconstruct the local URL with HTTPS even when Wrangler serves HTTP.
  const localOrigin = source && source.origin === origin && isLoopback(source) &&
    ((isLoopback(url) && source.port === url.port) || request.headers.get("host") === source.host);
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      (origin && origin !== site.origin && !localOrigin)) {
    return json("unavailable", 403);
  }

  try {
    const body = await readBody(request, "application/json", 4096);
    const input = subscription.safeParse(await body.json().catch(() => null));
    if (!input.success) return json("invalid", 400);
    if (input.data.website?.trim()) return json("success", 200);

    const { DB } = await getCloudflareEnv();
    if (!DB) return json("unavailable", 503);
    await DB.prepare("INSERT OR IGNORE INTO newsletter_subscribers (id, email, locale, created_at) VALUES (?, ?, ?, ?)")
      .bind(crypto.randomUUID(), input.data.email, input.data.locale, new Date().toISOString()).run();
    return json("success", 200);
  } catch (error) {
    if (error instanceof ApiError) return json("invalid", error.status);
    return json("unavailable", 503);
  }
}
