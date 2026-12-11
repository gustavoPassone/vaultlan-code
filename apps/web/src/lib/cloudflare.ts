import { getCloudflareContext } from "@opennextjs/cloudflare";

declare global {
  interface CloudflareEnv {
    DB?: Cloudflare.Env["DB"];
    MEDIA_BUCKET?: Cloudflare.Env["MEDIA_BUCKET"];
    NEXT_PUBLIC_MEDIA_BASE_URL?: string;
    ADMIN_EMAIL?: string;
    CF_ACCESS_TEAM_DOMAIN?: string;
    CF_ACCESS_AUD?: string;
    DEV_ADMIN_BYPASS?: string;
  }
}

export type VaultLanEnv = Pick<
  CloudflareEnv, "DB" | "MEDIA_BUCKET" | "NEXT_PUBLIC_MEDIA_BASE_URL" | "ADMIN_EMAIL" |
  "CF_ACCESS_TEAM_DOMAIN" | "CF_ACCESS_AUD" | "DEV_ADMIN_BYPASS"
>;

export async function getCloudflareEnv(): Promise<VaultLanEnv> {
  if (process.env.NEXT_PHASE === "phase-production-build") return {};
  try {
    return (await getCloudflareContext({ async: true })).env;
  } catch {
    return {};
  }
}
