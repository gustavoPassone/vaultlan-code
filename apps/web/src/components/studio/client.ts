"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

export class StudioRequestError extends Error {
  constructor(readonly code: string) { super(code); }
}

export async function studioRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/studio" + path, { cache: "no-store", ...init });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const code = data && typeof data === "object" && "error" in data && typeof data.error === "string"
      ? data.error : "INTERNAL_ERROR";
    throw new StudioRequestError(code);
  }
  return response.status === 204 ? undefined as T : await response.json() as T;
}

export function jsonRequest(method: string, value: unknown): RequestInit {
  return { method, body: JSON.stringify(value), headers: { "Content-Type": "application/json" } };
}

export function useStudioError() {
  const t = useTranslations("Studio");
  return (error: unknown) => {
    const code = error instanceof StudioRequestError ? error.code : "";
    return code && t.has("errors." + code) ? t("errors." + code) : t("errors.generic");
  };
}

export function useStudioData<T>(path: string, initial?: T) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ path: string; version: number; data?: T; error?: unknown } | undefined>(
    () => initial === undefined ? undefined : { data: initial, path, version: 0 },
  );
  useEffect(() => {
    const controller = new AbortController();
    studioRequest<T>(path, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setResult({ path, version, data }); })
      .catch((error: unknown) => { if (!controller.signal.aborted) setResult({ path, version, error }); });
    return () => controller.abort();
  }, [path, version]);
  const current = result?.path === path && result.version === version;
  return { data: result?.path === path ? result.data : undefined, error: current ? result.error : undefined,
    pending: !current, refresh: () => setVersion((generation) => generation + 1) };
}
