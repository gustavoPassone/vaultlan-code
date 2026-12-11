import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { SITE_ORIGIN } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/studio", "/api/studio", "/api/media/private", ...routing.locales.map((locale) => `/${locale}/studio`)],
    },
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
  };
}
