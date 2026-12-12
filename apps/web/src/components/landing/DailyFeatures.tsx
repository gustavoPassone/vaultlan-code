"use client";

import { useRef, useState } from "react";
import {
  BellOff,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileUp,
  Link2,
  MessageSquare,
  Play,
  Presentation,
  RefreshCw,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Volume2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

export function DailyFeatures() {
  const t = useTranslations("Home.daily");
  const containerRef = useRef<HTMLDivElement>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useGSAP(
    () => {
      const root = containerRef.current;
      if (!root) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const bands = root.querySelectorAll<HTMLElement>("[data-feature-band]");
        bands.forEach((band) => {
          const children = band.querySelectorAll<HTMLElement>("[data-feature-part]");
          gsap.from(children, {
            y: 22,
            opacity: 0,
            duration: 0.7,
            stagger: 0.1,
            ease: "power3.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: band,
              start: "top 84%",
              once: true,
            },
          });
        });

        const bar = root.querySelector<HTMLElement>("[data-transfer-bar]");
        if (bar) {
          gsap.fromTo(
            bar,
            { scaleX: 0.18, transformOrigin: "left center" },
            {
              scaleX: 0.86,
              duration: 1.25,
              ease: "power3.out",
              scrollTrigger: {
                trigger: bar,
                start: "top 86%",
                once: true,
              },
            },
          );
        }
      });

      return () => mm.revert();
    },
    { scope: containerRef },
  );

  async function handleCopySample() {
    try {
      await navigator.clipboard?.writeText("482917");
    } catch {
      // Clipboard API may be unavailable on non-HTTPS previews; keep visual confirmation.
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  }

  return (
    <div ref={containerRef} className="feature-bands">
      {/* Pillar 1: 2FA Codes without wiping Ctrl+C */}
      <article className="feature-band" data-feature-band>
        <div className="feature-copy" data-feature-part>
          <span className="section-eyebrow">01</span>
          <h3>{t("twoFa.title")}</h3>
          <p>{t("twoFa.description")}</p>
          <ul className="feature-points">
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("twoFa.point1")}</span>
            </li>
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("twoFa.point2")}</span>
            </li>
          </ul>
        </div>
        <div className="feature-visual" data-feature-part>
          <div className="feature-visual-frame">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem", marginBottom: "1rem" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", fontSize: "0.8rem", fontWeight: 600, color: "var(--text-secondary)" }}>
                <ShieldCheck size={16} strokeWidth={1.75} color="var(--accent-primary)" aria-hidden />
                {t("twoFa.mockSource")}
              </span>
              <span className="mono-data" style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                {t("twoFa.mockTime")}
              </span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "1rem",
                padding: "0.95rem 1.1rem",
                borderRadius: "12px",
                background: "var(--bg-canvas)",
                border: "1px solid var(--border-subtle)",
                flexWrap: "wrap",
              }}
            >
              <div>
                <div style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>{t("twoFa.mockLabel")}</div>
                <div className="mono-data" style={{ fontSize: "1.65rem", fontWeight: 600, letterSpacing: "0.08em", color: "var(--text-primary)", marginTop: "0.15rem" }}>
                  482 917
                </div>
              </div>
              <button
                type="button"
                className="vault-btn vault-btn-primary vault-btn-sm"
                onClick={handleCopySample}
              >
                {copiedCode ? <Check size={15} strokeWidth={2} aria-hidden /> : <Copy size={15} strokeWidth={1.75} aria-hidden />}
                {copiedCode ? t("twoFa.mockCopied") : t("twoFa.mockCopy")}
              </button>
            </div>

            <p style={{ marginTop: "0.85rem", fontSize: "0.8rem", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: "0.45rem" }}>
              <span className="status-led" aria-hidden />
              {t("twoFa.mockClipboardSafe")}
            </p>
          </div>
        </div>
      </article>

      {/* Pillar 2: Files at full Wi-Fi router speed */}
      <article className="feature-band reversed" data-feature-band>
        <div className="feature-copy" data-feature-part>
          <span className="section-eyebrow">02</span>
          <h3>{t("files.title")}</h3>
          <p>{t("files.description")}</p>
          <ul className="feature-points">
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("files.point1")}</span>
            </li>
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("files.point2")}</span>
            </li>
          </ul>
        </div>
        <div className="feature-visual" data-feature-part>
          <div className="feature-visual-frame">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", minWidth: 0 }}>
                <FileUp size={19} strokeWidth={1.75} color="var(--accent-primary)" aria-hidden />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: "0.94rem", color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {t("files.mockFile")}
                  </div>
                  <div className="mono-data" style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    1.21 GB / 1.40 GB · 86 MB/s
                  </div>
                </div>
              </div>
              <span className="mono-data" style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--accent-ink)" }}>
                86%
              </span>
            </div>

            <div style={{ marginTop: "1rem", width: "100%", height: "6px", borderRadius: "999px", background: "var(--bg-surface-active)", overflow: "hidden" }}>
              <div
                data-transfer-bar
                style={{ width: "100%", height: "100%", borderRadius: "999px", background: "var(--accent-primary)", transform: "scaleX(0.86)", transformOrigin: "left center" }}
              />
            </div>

            <div
              style={{
                marginTop: "1rem",
                paddingTop: "0.85rem",
                borderTop: "1px solid var(--divider-subtle)",
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                gap: "0.6rem",
                fontSize: "0.78rem",
                color: "var(--text-secondary)",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
                <Check size={14} strokeWidth={2} color="var(--status-connected)" aria-hidden />
                {t("files.mockOriginal")}
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
                <RefreshCw size={13} strokeWidth={1.75} color="var(--accent-primary)" aria-hidden />
                {t("files.mockResume")}
              </span>
            </div>
          </div>
        </div>
      </article>

      {/* Pillar 3: Notifications, Replies & 1-Tap Links */}
      <article className="feature-band" data-feature-band>
        <div className="feature-copy" data-feature-part>
          <span className="section-eyebrow">03</span>
          <h3>{t("notifications.title")}</h3>
          <p>{t("notifications.description")}</p>
          <ul className="feature-points">
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("notifications.point1")}</span>
            </li>
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("notifications.point2")}</span>
            </li>
          </ul>
        </div>
        <div className="feature-visual" data-feature-part>
          <div className="feature-visual-frame" style={{ display: "grid", gap: "0.95rem" }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "0.75rem" }}>
              <div style={{ display: "flex", gap: "0.65rem", alignItems: "flex-start" }}>
                <MessageSquare size={18} strokeWidth={1.75} color="var(--accent-primary)" style={{ marginTop: "0.15rem" }} aria-hidden />
                <div>
                  <div style={{ fontWeight: 600, fontSize: "0.92rem", color: "var(--text-primary)" }}>{t("notifications.mockSender")}</div>
                  <div style={{ fontSize: "0.86rem", color: "var(--text-secondary)", marginTop: "0.2rem" }}>{t("notifications.mockMessage")}</div>
                </div>
              </div>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", fontSize: "0.74rem", color: "var(--text-muted)" }}>
                <BellOff size={13} strokeWidth={1.75} aria-hidden />
                {t("notifications.mockMute")}
              </span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.75rem",
                padding: "0.65rem 0.85rem",
                borderRadius: "10px",
                background: "var(--bg-canvas)",
                border: "1px solid var(--border-subtle)",
                fontSize: "0.82rem",
                color: "var(--text-secondary)",
              }}
            >
              <span>{t("notifications.mockReplyDraft")}</span>
              <span style={{ color: "var(--accent-ink)", fontWeight: 600 }}>{t("notifications.mockReplyAction")}</span>
            </div>

            <div
              style={{
                paddingTop: "0.8rem",
                borderTop: "1px solid var(--divider-subtle)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.75rem",
                fontSize: "0.8rem",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", color: "var(--text-secondary)" }}>
                <Link2 size={15} strokeWidth={1.75} color="var(--accent-primary)" aria-hidden />
                {t("notifications.mockLinkLabel")}
              </span>
              <span className="mono-data" style={{ fontSize: "0.74rem", color: "var(--accent-ink)" }}>
                vaultlan.com/docs
              </span>
            </div>
          </div>
        </div>
      </article>

      {/* Pillar 4: Media, Trackpad & Slide Clicker */}
      <article className="feature-band reversed" data-feature-band>
        <div className="feature-copy" data-feature-part>
          <span className="section-eyebrow">04</span>
          <h3>{t("remote.title")}</h3>
          <p>{t("remote.description")}</p>
          <ul className="feature-points">
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("remote.point1")}</span>
            </li>
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("remote.point2")}</span>
            </li>
          </ul>
        </div>
        <div className="feature-visual" data-feature-part>
          <div className="feature-visual-frame" style={{ display: "grid", gap: "1rem" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: "0.94rem", color: "var(--text-primary)" }}>{t("remote.mockTrack")}</div>
                <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{t("remote.mockArtist")}</div>
              </div>
              <div style={{ display: "inline-flex", alignItems: "center", gap: "0.65rem" }} aria-hidden>
                <SkipBack size={17} strokeWidth={1.75} color="var(--text-secondary)" />
                <span
                  style={{
                    width: "2.35rem",
                    height: "2.35rem",
                    borderRadius: "999px",
                    background: "var(--accent-primary)",
                    color: "var(--button-ink)",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <Play size={15} strokeWidth={2} fill="currentColor" />
                </span>
                <SkipForward size={17} strokeWidth={1.75} color="var(--text-secondary)" />
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
              <Volume2 size={16} strokeWidth={1.75} color="var(--text-muted)" aria-hidden />
              <div style={{ flex: 1, height: "5px", borderRadius: "999px", background: "var(--bg-surface-active)", overflow: "hidden" }}>
                <div style={{ width: "74%", height: "100%", borderRadius: "999px", background: "var(--accent-primary)" }} />
              </div>
              <span className="mono-data" style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>
                74%
              </span>
            </div>

            <div
              style={{
                paddingTop: "0.85rem",
                borderTop: "1px solid var(--divider-subtle)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.75rem",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", fontSize: "0.82rem", fontWeight: 600, color: "var(--text-primary)" }}>
                <Presentation size={16} strokeWidth={1.75} color="var(--accent-primary)" aria-hidden />
                {t("remote.mockSlide")}
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", color: "var(--text-secondary)" }} aria-hidden>
                <span style={{ padding: "0.28rem 0.5rem", borderRadius: "7px", border: "1px solid var(--border-subtle)", background: "var(--bg-canvas)", display: "inline-flex" }}>
                  <ChevronLeft size={14} strokeWidth={1.75} />
                </span>
                <span style={{ padding: "0.28rem 0.5rem", borderRadius: "7px", border: "1px solid var(--border-subtle)", background: "var(--bg-canvas)", display: "inline-flex" }}>
                  <ChevronRight size={14} strokeWidth={1.75} />
                </span>
              </span>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
