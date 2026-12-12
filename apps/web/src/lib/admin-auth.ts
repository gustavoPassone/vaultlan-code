import { createRemoteJWKSet, jwtVerify } from "jose";
import { headers } from "next/headers";
import { getCloudflareEnv } from "./cloudflare";
import { ApiError, isLoopback, studioError } from "./http";

const accessJwtHeader = "cf-access-jwt-assertion";
const loopbackAddresses = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
let cachedKeys: { issuer: string; jwks: ReturnType<typeof createRemoteJWKSet> } | undefined;

function isLocalDevelopment(requestHeaders: Pick<Headers, "get">, request?: Request) {
  const host = requestHeaders.get("host");
  const forwardHost = requestHeaders.get("x-forwarded-host");
  const addresses = [requestHeaders.get("cf-connecting-ip"), requestHeaders.get("x-forwarded-for")];
  const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
  return (
    !!host && localHost.test(host) && (!forwardHost || localHost.test(forwardHost)) &&
    (!request || isLoopback(new URL(request.url))) &&
    addresses.every((ip) => ip === null || loopbackAddresses.has(ip))
  );
}

function requireSameOrigin(request: Request, localDev: boolean) {
  if (request.method === "GET" || request.method === "HEAD") return;
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    throw new ApiError(403, "STUDIO_ORIGIN_FORBIDDEN");
  }
  if (origin === null || origin === new URL(request.url).origin) return;
  // Next dev can reconstruct Request.url using the bound address instead of Host.
  const host = request.headers.get("host");
  if (localDev && host && origin === `http://${host}`) return;
  throw new ApiError(403, "STUDIO_ORIGIN_FORBIDDEN");
}

export async function requireAdminSession(request?: Request) {
  const env = await getCloudflareEnv();
  const requestHeaders = request?.headers ?? await headers();
  const email = env.ADMIN_EMAIL?.trim().toLowerCase();

  if (process.env.NODE_ENV === "development" && env.DEV_ADMIN_BYPASS === "true" &&
      isLocalDevelopment(requestHeaders, request) && email) {
    if (request) requireSameOrigin(request, true);
    console.warn("[VaultLAN Studio] Local development authentication bypass enabled");
    return { email, env, mode: "local" as const };
  }

  const token = requestHeaders.get(accessJwtHeader);
  if (!token || token.length > 8192) throw new ApiError(401, "ADMIN_AUTH_REQUIRED");

  const team = env.CF_ACCESS_TEAM_DOMAIN?.trim().toLowerCase().replace(/^https:\/\//, "")
    .replace(/\/$/, "").replace(/\.cloudflareaccess\.com$/, "");
  const audience = env.CF_ACCESS_AUD?.trim();
  if (!email || !audience || !team || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(team)) {
    throw new ApiError(403, "ADMIN_ACCESS_NOT_CONFIGURED");
  }

  const issuer = `https://${team}.cloudflareaccess.com`;
  if (cachedKeys?.issuer !== issuer) {
    cachedKeys = { issuer, jwks: createRemoteJWKSet(new URL("/cdn-cgi/access/certs", issuer)) };
  }

  let verifiedEmail: unknown;
  try {
    const { payload } = await jwtVerify(token, cachedKeys.jwks, {
      algorithms: ["RS256"],
      issuer,
      audience,
      requiredClaims: ["exp", "email"],
    });
    verifiedEmail = payload.email;
  } catch {
    throw new ApiError(401, "INVALID_ADMIN_TOKEN");
  }

  if (typeof verifiedEmail !== "string" || verifiedEmail.toLowerCase() !== email) {
    throw new ApiError(403, "ADMIN_FORBIDDEN");
  }

  if (request) requireSameOrigin(request, false);
  return { email, env, mode: "access" as const };
}

export async function studioOptions(request: Request) {
  try {
    await requireAdminSession(request);
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return studioError(error);
  }
}
