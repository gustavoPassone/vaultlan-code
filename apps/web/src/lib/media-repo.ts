import { z } from "zod";
import { type VaultLanEnv } from "./cloudflare";
import { ApiError, readBody } from "./http";

export const MEDIA_ROUTE = "/api/media";
export const MEDIA_CACHE = "public, max-age=31536000, immutable";
const maxImageBytes = 5 * 1024 * 1024;
const extensions = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/avif": "avif",
} as const;
type ImageType = keyof typeof extensions;

export type MediaAsset = {
  id: string;
  r2_key: string;
  public_url: string;
  file_name: string;
  mime_type: ImageType;
  size_bytes: number;
  width: number | null;
  height: number | null;
  alt_text: string;
  created_at: string;
};

export function isImageType(type: string): type is ImageType {
  return Object.hasOwn(extensions, type);
}

export function isPublicMediaKey(key: string) {
  return /^posts\/\d{4}\/(?:0[1-9]|1[0-2])\/[0-9a-f-]{36}-[a-z0-9-]{1,80}\.(?:webp|png|jpg|avif)$/.test(key);
}

export function mediaBaseUrl(env: VaultLanEnv, local: boolean) {
  const value = env.NEXT_PUBLIC_MEDIA_BASE_URL?.trim().replace(/\/+$/, "");
  if (local || value === MEDIA_ROUTE) return MEDIA_ROUTE;
  if (!value) throw new ApiError(503, "MEDIA_BASE_UNAVAILABLE");
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new ApiError(503, "MEDIA_BASE_UNAVAILABLE");
  }
  return value;
}

export function requireBucket(env: VaultLanEnv) {
  if (!env.MEDIA_BUCKET) throw new ApiError(503, "R2_UNAVAILABLE");
  return env.MEDIA_BUCKET;
}

function matchesImageType(bytes: Uint8Array, type: ImageType) {
  const matches = (offset: number, signature: number[]) =>
    signature.every((byte, index) => bytes[offset + index] === byte);
  const fourCC = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  switch (type) {
    case "image/png":
      return bytes.length >= 33 && matches(0, [137, 80, 78, 71, 13, 10, 26, 10]) && fourCC(12) === "IHDR";
    case "image/jpeg":
      return bytes.length >= 4 && matches(0, [255, 216, 255]) && matches(bytes.length - 2, [255, 217]);
    case "image/webp":
      return bytes.length >= 20 && fourCC(0) === "RIFF" && fourCC(8) === "WEBP" &&
        ["VP8 ", "VP8L", "VP8X"].includes(fourCC(12));
    case "image/avif": {
      if (bytes.length < 16 || fourCC(4) !== "ftyp") return false;
      const boxLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
      if (boxLength < 16 || boxLength > bytes.length || boxLength > 1024 || boxLength % 4 !== 0) return false;
      if (["avif", "avis"].includes(fourCC(8))) return true;
      for (let offset = 16; offset < boxLength; offset += 4) {
        if (["avif", "avis"].includes(fourCC(offset))) return true;
      }
      return false;
    }
  }
}

const mediaFields = z.object({
  alt_text: z.string().trim().max(250).nullable().transform((value) => value ?? ""),
  width: z.string().regex(/^\d{1,5}$/).transform(Number).pipe(z.number().min(1)).nullable(),
  height: z.string().regex(/^\d{1,5}$/).transform(Number).pipe(z.number().min(1)).nullable(),
});

export async function readImageUpload(request: Request) {
  const body = await readBody(request, "multipart/form-data", maxImageBytes + 64 * 1024);
  const form = await body.formData().catch(() => {
    throw new ApiError(400, "INVALID_MULTIPART");
  });
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) throw new ApiError(400, "IMAGE_REQUIRED");
  if (file.size > maxImageBytes) throw new ApiError(413, "IMAGE_TOO_LARGE");
  if (!isImageType(file.type)) throw new ApiError(415, "UNSUPPORTED_IMAGE");
  const fields = mediaFields.safeParse({
    alt_text: form.get("alt_text"),
    width: form.get("width"),
    height: form.get("height"),
  });
  if (!fields.success) throw new ApiError(400, "INVALID_IMAGE_METADATA");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesImageType(bytes, file.type)) throw new ApiError(415, "INVALID_IMAGE");

  return { bytes, type: file.type, name: file.name, ...fields.data };
}

export function listMedia(db: D1Database, limit: number, offset: number) {
  return db.prepare("SELECT * FROM media_assets ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?")
    .bind(limit, offset).all<MediaAsset>();
}

export async function mediaStats(db: D1Database) {
  return await db.prepare("SELECT COUNT(*) AS totalCount, COALESCE(SUM(size_bytes),0) AS totalBytes FROM media_assets")
    .first<{ totalCount: number; totalBytes: number }>() ?? { totalCount: 0, totalBytes: 0 };
}

export function updateMediaAlt(db: D1Database, id: string, alt: string) {
  return db.prepare("UPDATE media_assets SET alt_text = ? WHERE id = ? RETURNING *").bind(alt, id).first<MediaAsset>();
}

export async function saveMedia(
  db: D1Database, bucket: R2Bucket, base: string, image: Awaited<ReturnType<typeof readImageUpload>>,
) {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const fileName = image.name.split(/[\\/]/).pop()?.replace(/[\x00-\x1f\x7f]/g, "").slice(0, 250) || "image";
  const slug = fileName.replace(/\.[^.]*$/, "").normalize("NFKD").replace(/\p{Mark}/gu, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 80).replace(/^-+|-+$/g, "") || "image";
  const key = `posts/${now.slice(0, 4)}/${now.slice(5, 7)}/${id}-${slug}.${extensions[image.type]}`;
  const url = `${base}/${key}`;

  await bucket.put(key, image.bytes, { httpMetadata: { contentType: image.type, cacheControl: MEDIA_CACHE } });
  try {
    return await db.prepare(`
      INSERT INTO media_assets (
        id, r2_key, public_url, file_name, mime_type, size_bytes, width, height, alt_text, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING *
    `).bind(
      id, key, url, fileName, image.type, image.bytes.byteLength, image.width, image.height, image.alt_text, now,
    ).first<MediaAsset>();
  } catch (error) {
    await bucket.delete(key).catch(() => console.error("[VaultLAN Studio] Media rollback failed"));
    throw error;
  }
}

export async function deleteMedia(db: D1Database, bucket: R2Bucket, id: string, force: boolean) {
  const asset = await db.prepare("SELECT r2_key, public_url FROM media_assets WHERE id = ?")
    .bind(id).first<Pick<MediaAsset, "r2_key" | "public_url">>();
  if (!asset) return "missing";
  const references = await db.prepare("SELECT COUNT(*) AS count FROM posts WHERE cover_url = ? OR instr(content_html, ?) > 0")
    .bind(asset.public_url, 'src="' + asset.public_url + '"')
    .first<number>("count");
  if (references && !force) return "in-use";
  await bucket.delete(asset.r2_key);
  await db.batch([
    db.prepare("UPDATE posts SET cover_url = NULL, cover_alt = NULL, updated_at = ? WHERE cover_url = ?")
      .bind(new Date().toISOString(), asset.public_url),
    db.prepare("DELETE FROM media_assets WHERE id = ?").bind(id),
  ]);
  return "deleted";
}
