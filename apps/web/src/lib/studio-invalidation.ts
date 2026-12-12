import { revalidatePath } from "next/cache";
import { routing } from "@/i18n/routing";
import { articlePath, type Locale } from "./seo";

export function revalidatePublication(...posts: { locale: Locale; slug: string }[]) {
  for (const { locale, slug } of posts) revalidatePath(articlePath(locale, slug));
  for (const locale of routing.locales) {
    revalidatePath("/" + locale);
    revalidatePath("/" + locale + "/blog");
  }
  revalidatePath("/[locale]/blog/[slug]", "page");
  revalidatePath("/api/feed.json");
  revalidatePath("/sitemap.xml");
}
