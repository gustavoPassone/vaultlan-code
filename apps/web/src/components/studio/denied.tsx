import { ShieldAlert } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { studioLocale } from "@/lib/studio-session";

export async function StudioDenied({ status }: { status: 401 | 403 }) {
  const locale = await studioLocale();
  const t = await getTranslations({ locale, namespace: "Studio" });
  return <main className="studio-denied">
    <section className="panel">
      <ShieldAlert size={28} strokeWidth={1.75} aria-hidden />
      <h1>{status} · {t(status === 401 ? "unauthorized" : "forbidden")}</h1>
      <p>{t(status === 401 ? "unauthorizedHint" : "forbiddenHint")}</p>
      <Link className="button" href={"/" + locale}>{t("publicSite")}</Link>
    </section>
  </main>;
}
