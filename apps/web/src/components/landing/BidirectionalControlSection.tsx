"use client";

import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Clock,
  Flashlight,
  Laptop,
  Moon,
  MousePointerClick,
  Music,
  Phone,
  Play,
  Presentation,
  SkipBack,
  SkipForward,
  Smartphone,
  Sparkles,
  Sun,
  Volume2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

type DirectionTab = "phoneToPc" | "pcToPhone";

export function BidirectionalControlSection() {
  const t = useTranslations("Home.bidirectional");
  const [tab, setTab] = useState<DirectionTab>("phoneToPc");
  const panelRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const panel = panelRef.current;
      if (!panel) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          panel,
          { opacity: 0, y: 8 },
          { opacity: 1, y: 0, duration: 0.2, ease: "power3.out", clearProps: "transform,opacity" },
        );
      });
      return () => mm.revert();
    },
    { scope: panelRef, dependencies: [tab] },
  );

  const contextTags = [
    t("phoneToPc.tags.1"),
    t("phoneToPc.tags.2"),
    t("phoneToPc.tags.3"),
    t("phoneToPc.tags.4"),
    t("phoneToPc.tags.5"),
  ];

  const hardwareTags = [
    t("pcToPhone.tags.1"),
    t("pcToPhone.tags.2"),
    t("pcToPhone.tags.3"),
    t("pcToPhone.tags.4"),
    t("pcToPhone.tags.5"),
  ];

  return (
    <div className="bidir-shell">
      {/* Clean 2-Tab Segmented Switcher */}
      <div className="bidir-switcher-wrap">
        <div
          className="bidir-segmented"
          role="tablist"
          aria-label={t("switcherAria")}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
              event.preventDefault();
              setTab((cur) => (cur === "phoneToPc" ? "pcToPhone" : "phoneToPc"));
            }
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "phoneToPc"}
            className={tab === "phoneToPc" ? "bidir-tab active" : "bidir-tab"}
            onClick={() => setTab("phoneToPc")}
          >
            <Smartphone size={15} strokeWidth={1.75} aria-hidden />
            <span>{t("tabPhoneToPc")}</span>
            <ArrowRight size={13} strokeWidth={2} className="bidir-tab-arrow" aria-hidden />
            <Laptop size={15} strokeWidth={1.75} aria-hidden />
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === "pcToPhone"}
            className={tab === "pcToPhone" ? "bidir-tab active" : "bidir-tab"}
            onClick={() => setTab("pcToPhone")}
          >
            <Laptop size={15} strokeWidth={1.75} aria-hidden />
            <span>{t("tabPcToPhone")}</span>
            <ArrowRight size={13} strokeWidth={2} className="bidir-tab-arrow" aria-hidden />
            <Smartphone size={15} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
      </div>

      {/* Editorial 2-Column Panel (Hairline Rows Left + Focused Control Schematic Right) */}
      <div ref={panelRef} className="bidir-panel" role="tabpanel">
        {tab === "phoneToPc" ? (
          <>
            <div className="bidir-list">
              <div className="bidir-row">
                <div className="bidir-row-head">
                  <span className="bidir-icon" aria-hidden>
                    <Sparkles size={16} strokeWidth={1.75} />
                  </span>
                  <h3>{t("phoneToPc.context.title")}</h3>
                </div>
                <p>{t("phoneToPc.context.description")}</p>
                <div className="bidir-tag-row">
                  {contextTags.map((label) => (
                    <span key={label} className="bidir-tag">
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="bidir-row">
                <div className="bidir-row-head">
                  <span className="bidir-icon" aria-hidden>
                    <MousePointerClick size={16} strokeWidth={1.75} />
                  </span>
                  <h3>{t("phoneToPc.trackpad.title")}</h3>
                </div>
                <p>{t("phoneToPc.trackpad.description")}</p>
              </div>

              <div className="bidir-row">
                <div className="bidir-row-head">
                  <span className="bidir-icon" aria-hidden>
                    <Clock size={16} strokeWidth={1.75} />
                  </span>
                  <h3>{t("phoneToPc.power.title")}</h3>
                </div>
                <p>{t("phoneToPc.power.description")}</p>
              </div>
            </div>

            <div className="bidir-visual" aria-hidden>
              <div className="bidir-mock-surface">
                <div className="bidir-mock-top">
                  <span className="bidir-mock-eyebrow">
                    <Presentation size={13} strokeWidth={1.8} color="#F97316" />
                    <span>{t("phoneToPc.mockFocus")}</span>
                  </span>
                  <span className="bidir-mock-pill mono-data">{t("phoneToPc.mockAuto")}</span>
                </div>

                <div className="bidir-slide-controls">
                  <span className="bidir-slide-btn secondary">
                    <ArrowLeft size={14} strokeWidth={2} />
                    <span>{t("phoneToPc.mockPrev")}</span>
                  </span>
                  <span className="bidir-slide-btn primary">
                    <span>{t("phoneToPc.mockNext")}</span>
                    <ArrowRight size={14} strokeWidth={2.2} />
                  </span>
                </div>

                <div className="bidir-mock-divider" />

                <div className="bidir-sleep-strip">
                  <div className="bidir-sleep-label">
                    <Moon size={13} strokeWidth={1.8} color="#F97316" />
                    <span>{t("phoneToPc.mockSleepTitle")}</span>
                  </div>
                  <div className="bidir-sleep-chips mono-data">
                    <span>15m</span>
                    <span className="active">30m</span>
                    <span>60m</span>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="bidir-list">
              <div className="bidir-row">
                <div className="bidir-row-head">
                  <span className="bidir-icon" aria-hidden>
                    <Flashlight size={16} strokeWidth={1.75} />
                  </span>
                  <h3>{t("pcToPhone.hardware.title")}</h3>
                </div>
                <p>{t("pcToPhone.hardware.description")}</p>
                <div className="bidir-tag-row">
                  {hardwareTags.map((label) => (
                    <span key={label} className="bidir-tag">
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="bidir-row">
                <div className="bidir-row-head">
                  <span className="bidir-icon" aria-hidden>
                    <Music size={16} strokeWidth={1.75} />
                  </span>
                  <h3>{t("pcToPhone.media.title")}</h3>
                </div>
                <p>{t("pcToPhone.media.description")}</p>
              </div>

              <div className="bidir-row">
                <div className="bidir-row-head">
                  <span className="bidir-icon" aria-hidden>
                    <Phone size={16} strokeWidth={1.75} />
                  </span>
                  <h3>{t("pcToPhone.dial.title")}</h3>
                </div>
                <p>{t("pcToPhone.dial.description")}</p>
              </div>
            </div>

            <div className="bidir-visual" aria-hidden>
              <div className="bidir-mock-surface">
                <div className="bidir-mock-top">
                  <span className="bidir-mock-eyebrow">
                    <Smartphone size={13} strokeWidth={1.8} color="#F97316" />
                    <span>{t("pcToPhone.mockHeading")}</span>
                  </span>
                  <span className="bidir-mock-live">
                    <span className="status-led" />
                    <span>{t("pcToPhone.mockLive")}</span>
                  </span>
                </div>

                <div className="bidir-ringer-mock">
                  <span>{t("pcToPhone.mockNormal")}</span>
                  <span className="active">{t("pcToPhone.mockVibrate")}</span>
                  <span>{t("pcToPhone.mockSilent")}</span>
                </div>

                <div className="bidir-mini-rows">
                  <div className="bidir-mini-row">
                    <span>
                      <Flashlight size={13} strokeWidth={1.8} color="#F97316" />
                      {t("pcToPhone.mockTorch")}
                    </span>
                    <span className="stage-mini-switch on">
                      <span className="stage-mini-switch-thumb" />
                    </span>
                  </div>
                  <div className="bidir-mini-row">
                    <span>
                      <Sun size={13} strokeWidth={1.8} color="#9CA3AF" />
                      {t("pcToPhone.mockBrightness")}
                    </span>
                    <span className="mono-data" style={{ color: "#FB923C", fontSize: "0.75rem" }}>65%</span>
                  </div>
                  <div className="bidir-mini-row">
                    <span>
                      <BellRing size={13} strokeWidth={1.8} color="#9CA3AF" />
                      {t("pcToPhone.mockFindPhone")}
                    </span>
                    <span className="bidir-mini-btn">{t("pcToPhone.mockRing")}</span>
                  </div>
                </div>

                <div className="bidir-mock-divider" />

                <div className="bidir-phone-media-strip">
                  <div className="bidir-phone-media-info">
                    <Music size={13} strokeWidth={1.8} color="#F97316" />
                    <div>
                      <strong>{t("pcToPhone.mockMediaTrack")}</strong>
                      <small>{t("pcToPhone.mockMediaApp")}</small>
                    </div>
                  </div>
                  <div className="bidir-phone-media-btns">
                    <SkipBack size={12} strokeWidth={1.9} />
                    <span className="bidir-play-dot">
                      <Play size={11} strokeWidth={2.2} fill="currentColor" />
                    </span>
                    <SkipForward size={12} strokeWidth={1.9} />
                    <Volume2 size={12} strokeWidth={1.9} />
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
