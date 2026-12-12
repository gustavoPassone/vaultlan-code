import { cache } from "react";
import { headers } from "next/headers";
import { forbidden, unauthorized } from "next/navigation";
import { requireAdminSession } from "./admin-auth";
import { ApiError } from "./http";
import type { Locale } from "./seo";

export const studioSession = cache(async () => {
  try {
    return await requireAdminSession();
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) forbidden();
    unauthorized();
  }
});

export const studioLocale = cache(async (): Promise<Locale> => {
  const preference = (await headers()).get("accept-language") ?? "";
  const languages = preference.split(",").map((part) => {
    const [tag, quality] = part.trim().toLowerCase().split(";");
    return { language: tag.split("-")[0], quality: quality ? Number(quality.slice(2)) : 1 };
  }).sort((a, b) => b.quality - a.quality);
  for (const { language, quality } of languages) {
    if (quality > 0 && (language === "pt" || language === "en" || language === "es")) return language;
  }
  return "pt";
});
