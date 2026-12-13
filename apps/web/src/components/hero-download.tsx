"use client";

import { useState } from "react";
import { ArrowDownToLine, ArrowRight, Monitor, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { thanksPath, type Platform } from "@/config/downloads";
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
    </div>
  );
}
