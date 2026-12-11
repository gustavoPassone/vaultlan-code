"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDownToLine, Monitor, Smartphone } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useTranslations } from "next-intl";
import { thanksPath, type Platform } from "@/config/downloads";
import { site } from "@/config/site";
import type { Locale } from "@/lib/seo";

export function HeroDownload({ locale, initialPlatform }: { locale: Locale; initialPlatform: Platform }) {
  const t = useTranslations("Download");
  const [platform, choose] = useState(initialPlatform);
  const androidPath = "/" + locale + "/download?platform=android";

  return <div className="hero-download">
    <div className="segmented" role="group" aria-label={t("platform")}>
      <button type="button" aria-pressed={platform === "windows"} onClick={() => choose("windows")}>
        <Monitor size={17} strokeWidth={1.75} aria-hidden />{t("windows")}
      </button>
      <button type="button" aria-pressed={platform === "android"} onClick={() => choose("android")}>
        <Smartphone size={17} strokeWidth={1.75} aria-hidden />{t("android")}
      </button>
    </div>
    <Link className="button primary hero-cta" href={thanksPath(locale, platform)}>
      <ArrowDownToLine size={19} strokeWidth={1.75} aria-hidden />{t(platform + "Cta")}
    </Link>
    {platform === "windows" ? <Link href={androidPath} className="qr-link">
      <QRCodeSVG value={site.origin + androidPath} size={72} marginSize={4} bgColor="#FFFFFF" fgColor="#0F172A" aria-hidden />
      <span><strong>{t("qrTitle")}</strong><small>{t("qrHint")}</small></span>
    </Link> : <Link href={"/" + locale + "/download?platform=windows"} className="text-link hero-windows">{t("viewWindows")}</Link>}
  </div>;
}
