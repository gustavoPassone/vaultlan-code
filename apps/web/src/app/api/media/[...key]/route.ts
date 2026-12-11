import { getCloudflareEnv } from "@/lib/cloudflare";
import { isLoopback } from "@/lib/http";
import { MEDIA_CACHE, MEDIA_ROUTE, isImageType, isPublicMediaKey, mediaBaseUrl } from "@/lib/media-repo";

export async function GET(request: Request, context: RouteContext<"/api/media/[...key]">) {
  const { key: segments } = await context.params;
  const key = segments.join("/");
  if (!isPublicMediaKey(key)) return new Response(null, { status: 404 });

  try {
    const env = await getCloudflareEnv();
    if (mediaBaseUrl(env, isLoopback(new URL(request.url))) !== MEDIA_ROUTE) {
      return new Response(null, { status: 404 });
    }
    if (!env.MEDIA_BUCKET) return new Response(null, { status: 503 });

    const object = await env.MEDIA_BUCKET.get(key);
    const type = object?.httpMetadata?.contentType ?? "";
    if (!object || !isImageType(type)) {
      await object?.body.cancel();
      return new Response(null, { status: 404 });
    }

    const headers = {
      "Content-Type": type,
      "Cache-Control": MEDIA_CACHE,
      "X-Content-Type-Options": "nosniff",
      ETag: object.httpEtag,
    };
    const etags = request.headers.get("if-none-match")?.split(",").map((tag) => tag.trim().replace(/^W\//, ""));
    if (etags?.includes("*") || etags?.includes(object.httpEtag)) {
      await object.body.cancel();
      return new Response(null, { status: 304, headers });
    }
    return new Response(object.body, {
      headers: { ...headers, "Content-Length": String(object.size) },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
