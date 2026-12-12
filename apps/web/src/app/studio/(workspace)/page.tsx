import { getTranslations } from "next-intl/server";
import { StudioDashboard } from "@/components/studio/dashboard";
import { requireDatabase, postCounts } from "@/lib/posts-repo";
import { studioPostPage } from "@/lib/studio-posts";
import { mediaStats } from "@/lib/media-repo";
import { subscriberCounts } from "@/lib/studio-subscribers";
import { studioLocale, studioSession } from "@/lib/studio-session";

export default async function StudioHome() {
  const { env } = await studioSession();
  const locale = await studioLocale();
  const t = await getTranslations({ locale, namespace: "Studio" });
  const db = requireDatabase(env);
  const [posts, media, subscribers, page] = await Promise.all([
    postCounts(db), mediaStats(db), subscriberCounts(db), studioPostPage(db, { limit: 21, offset: 0 }),
  ]);
  const numbers = new Intl.NumberFormat(locale);
  const bytes = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  const overview = [
    [t("published"), numbers.format(posts?.published ?? 0)],
    [t("drafts"), numbers.format(posts?.drafts ?? 0)],
    [t("subscriberCount"), numbers.format(subscribers.total)],
    [t("storage"), t("quotaValue", { used: bytes.format(media.totalBytes / 1_000_000_000) })],
  ];
  return <div className="studio-page">
    <StudioDashboard overview={overview} initial={page} />
  </div>;
}
