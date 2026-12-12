import { z } from "zod";
import { requireAdminSession, studioOptions } from "@/lib/admin-auth";
import { articleContent } from "@/lib/article-content";
import { ApiError, readBody, studioError, studioJson } from "@/lib/http";

export { studioOptions as OPTIONS };

export async function POST(request: Request) {
  try {
    await requireAdminSession(request);
    const body = await readBody(request, "application/json", 512 * 1024);
    const input = z.object({ html: z.string().max(250_000) }).safeParse(await body.json().catch(() => null));
    if (!input.success) throw new ApiError(400, "INVALID_POST");
    return studioJson({ content: articleContent(input.data.html) });
  } catch (error) { return studioError(error); }
}
