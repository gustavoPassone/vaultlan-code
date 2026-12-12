"use client";

import { useRef } from "react";
import {
  Bell,
  Clipboard,
  FileUp,
  LockKeyhole,
  Monitor,
  MousePointer2,
  Play,
  ShieldCheck,
  Smartphone,
  Wifi,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { site } from "@/config/site";

gsap.registerPlugin(ScrollTrigger, useGSAP);

/**
 * Decoupled full-width Hero product stage.
 * Structured cleanly in Etapa A and prepared to host the full dual-app looping
 * animation + scroll parallax choreography in Web — Etapa B without altering page.tsx.
 */
export function HeroProductStage() {
  const t = useTranslations("Stage");
  const stageRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = stageRef.current;
      if (!root) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(root, {
          y: 26,
          opacity: 0,
          scale: 0.985,
          duration: 0.85,
          delay: 0.14,
          ease: "power3.out",
          clearProps: "transform,opacity",
        });
      });

      return () => mm.revert();
    },
    { scope: stageRef },
  );

  return (
    <div className="hero-stage-wrap">
      <div ref={stageRef} className="hero-stage-frame" aria-label={t("ariaLabel")}>
        <div className="hero-stage-topbar">
          <span className="hero-stage-brand">
            <ShieldCheck size={17} strokeWidth={1.75} color="#F97316" aria-hidden />
            {site.name}
          </span>
          <span className="hero-stage-status">
            <span className="status-led" aria-hidden />
            <span>{t("tunnelActive")}</span>
            <span aria-hidden>·</span>
            <span className="mono-data">1.8 ms</span>
          </span>
        </div>

        <div className="hero-stage-grid">
          {/* Desktop Companion Frame */}
          <div className="stage-surface">
            <div className="stage-row-split">
              <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
                <Monitor size={18} strokeWidth={1.75} color="#F97316" aria-hidden />
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: "1rem", letterSpacing: "-0.02em" }}>
                    {t("desktopDevice")}
                  </div>
                  <div className="mono-data" style={{ fontSize: "0.74rem", color: "#6B7280" }}>
                    192.168.1.24 · {t("localWifi")}
                  </div>
                </div>
              </div>
              <span className="stage-pill-orange">
                <Wifi size={13} strokeWidth={1.75} aria-hidden />
                {t("zeroCloudBadge")}
              </span>
            </div>

            <dl className="stage-telemetry">
              <div>
                <dt>{t("batteryLabel")}</dt>
                <dd>84%</dd>
              </div>
              <div>
                <dt>{t("storageLabel")}</dt>
                <dd>42.6 GB</dd>
              </div>
              <div>
                <dt>{t("speedLabel")}</dt>
                <dd>86 MB/s</dd>
              </div>
            </dl>

            <div style={{ display: "grid", gap: "0.75rem" }}>
              <div className="stage-row-split" style={{ fontSize: "0.82rem" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", color: "#E5E7EB", fontWeight: 500 }}>
                  <FileUp size={15} strokeWidth={1.75} color="#F97316" aria-hidden />
                  {t("sampleFile")}
                </span>
                <span className="mono-data" style={{ fontSize: "0.75rem", color: "#9CA3AF" }}>
                  78% · 86 MB/s
                </span>
              </div>
              <div className="stage-progress-track">
                <div className="stage-progress-fill" style={{ width: "78%" }} />
              </div>
              <div className="stage-row-split" style={{ fontSize: "0.76rem", color: "#9CA3AF", paddingTop: "0.25rem" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
                  <Bell size={14} strokeWidth={1.75} color="#F97316" aria-hidden />
                  {t("twoFaSample")}
                </span>
                <span className="mono-data" style={{ color: "#FB923C", fontWeight: 600 }}>
                  482 917
                </span>
              </div>
            </div>
          </div>

          {/* Android Companion Frame */}
          <div className="stage-phone-surface">
            <div className="stage-row-split">
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", fontSize: "0.82rem", fontWeight: 600 }}>
                <Smartphone size={16} strokeWidth={1.75} color="#F97316" aria-hidden />
                {t("phoneDevice")}
              </span>
              <span className="status-led" aria-hidden />
            </div>

            <div className="stage-phone-tiles">
              <div className="stage-phone-tile">
                <FileUp size={16} strokeWidth={1.75} aria-hidden />
                <span>{t("tileSendFile")}</span>
              </div>
              <div className="stage-phone-tile">
                <Clipboard size={16} strokeWidth={1.75} aria-hidden />
                <span>{t("tileClipboard")}</span>
              </div>
              <div className="stage-phone-tile">
                <MousePointer2 size={16} strokeWidth={1.75} aria-hidden />
                <span>{t("tileTrackpad")}</span>
              </div>
              <div className="stage-phone-tile">
                <LockKeyhole size={16} strokeWidth={1.75} aria-hidden />
                <span>{t("tileLockPc")}</span>
              </div>
            </div>

            <div
              style={{
                borderTop: "1px solid rgba(255, 255, 255, 0.07)",
                paddingTop: "0.8rem",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.6rem",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#F4F4F6", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {t("mediaNowPlaying")}
                </div>
                <div style={{ fontSize: "0.7rem", color: "#6B7280" }}>{t("mediaControlLabel")}</div>
              </div>
              <span
                style={{
                  width: "2rem",
                  height: "2rem",
                  borderRadius: "999px",
                  background: "#F97316",
                  color: "#0E0F12",
                  display: "grid",
                  placeItems: "center",
                  flex: "none",
                }}
                aria-hidden
              >
                <Play size={13} strokeWidth={2.2} fill="currentColor" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
