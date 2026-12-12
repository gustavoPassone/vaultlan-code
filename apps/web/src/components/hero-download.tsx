"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDownToLine, ArrowRight, Monitor, Smartphone } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useTranslations } from "next-intl";
import { thanksPath, type Platform } from "@/config/downloads";
import { site } from "@/config/site";
import type { Locale } from "@/lib/seo";
import { VaultButton } from "./ui/VaultButton";

export function HeroDownload({
  locale,
  initialPlatform,
}: {
  locale: Locale;
  initialPlatform: Platform;
}) {
  const t = useTranslations("Download");
  const home = useTranslations("Home");
  const [platform, choose] = useState(initialPlatform);
  const androidPath = "/" + locale + "/download?platform=android";

  return (
    <div className="hero-download-centered">
      <div className="segmented" role="group" aria-label={t("platform")}>
        <button
          type="button"
          aria-pressed={platform === "windows"}
          onClick={() => choose("windows")}
        >
          <Monitor size={16} strokeWidth={1.75} aria-hidden />
          {t("windows")} 10/11
        </button>
        <button
          type="button"
          aria-pressed={platform === "android"}
          onClick={() => choose("android")}
        >
          <Smartphone size={16} strokeWidth={1.75} aria-hidden />
          {t("android")}
        </button>
      </div>

      <div className="hero-actions-row">
        <VaultButton variant="primary" size="lg" href={thanksPath(locale, platform)}>
          <ArrowDownToLine size={18} strokeWidth={1.75} aria-hidden />
          {t(platform + "Cta")}
        </VaultButton>
        <VaultButton variant="secondary" size="lg" href="#how-it-works">
          {home("seeHowItWorks")}
          <ArrowRight size={16} strokeWidth={1.75} className="vault-btn-icon vault-btn-icon-shift" aria-hidden />
        </VaultButton>
      </div>

      {platform === "windows" ? (
        <Link href={androidPath} className="hero-qr-bar">
          <QRCodeSVG
            value={site.origin + androidPath}
            size={56}
            marginSize={3}
            bgColor="#FFFFFF"
            fgColor="#111317"
            aria-hidden
          />
          <span>
            <strong>{t("qrTitle")}</strong>
            <small>{t("qrHint")}</small>
          </span>
        </Link>
      ) : (
        <Link href={"/" + locale + "/download?platform=windows"} className="text-link">
          {t("viewWindows")}
          <ArrowRight size={15} strokeWidth={1.75} aria-hidden />
        </Link>
      )}
    </div>
  );
}
