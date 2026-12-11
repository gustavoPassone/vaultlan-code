export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

export function isLoopback(url: URL) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}

export function studioJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function studioError(error: unknown) {
  if (error instanceof ApiError) {
    return studioJson({ error: error.code }, error.status);
  }

  // SQLite and parser errors can contain request data. Keep logs free of it.
  console.error("[VaultLAN Studio] Request failed");
  return studioJson({ error: "INTERNAL_ERROR" }, 500);
}

export async function readBody(request: Request, mime: string, maxBytes: number) {
  const type = request.headers.get("content-type") ?? "";
  if (type.split(";")[0].trim().toLowerCase() !== mime) {
    throw new ApiError(415, "UNSUPPORTED_CONTENT_TYPE");
  }
  if (Number(request.headers.get("content-length")) > maxBytes) {
    throw new ApiError(413, "BODY_TOO_LARGE");
  }
  if (!request.body) throw new ApiError(400, "MISSING_BODY");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new ApiError(413, "BODY_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new Response(bytes, { headers: { "Content-Type": type } });
}

export function pagination(url: URL) {
  const limit = Number(url.searchParams.get("limit") ?? "25");
  const offset = Number(url.searchParams.get("offset") ?? "0");
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100 ||
      !Number.isSafeInteger(offset) || offset < 0 || offset > 100_000) {
    throw new ApiError(400, "INVALID_PAGINATION");
  }
  return { limit, offset };
}
