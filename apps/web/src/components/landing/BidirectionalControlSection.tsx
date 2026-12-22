"use client";

import { useEffect, useRef, useState } from "react";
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
  Pause,
  Phone,
  Play,
  Presentation,
  SkipBack,
  SkipForward,
  Smartphone,
  Sparkles,
  Sun,
  Vibrate,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useInViewport, useReducedMotionPref } from "@/components/motion/useShowcaseLifecycle";

type DirectionTab = "phoneToPc" | "pcToPhone";
type RingerMode = "normal" | "vibrate" | "silent";

const SLEEP_OPTIONS = [15, 30, 60] as const;

export function BidirectionalControlSection() {
  const t = useTranslations("Home.bidirectional");
  const panelRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotionPref();
  const { hasEntered } = useInViewport(panelRef, { rootMargin: "0px 0px -8% 0px", threshold: 0.15 });

  const [tab, setTab] = useState<DirectionTab>("phoneToPc");

  // Interactive Phone -> PC preview state (mirrors Android Contextual Shortcuts + Sleep Timer)
  const [slideNum, setSlideNum] = useState(3);
  const [sleepIdx, setSleepIdx] = useState<0 | 1 | 2>(0);

  // Interactive PC -> Phone preview state (mirrors Desktop ShortcutsScreen + AndroidMediaCard)
  const [ringer, setRinger] = useState<RingerMode>("normal");
  const [torchOn, setTorchOn] = useState(false);
  const [brightness, setBrightness] = useState(45);
  const [ringing, setRinging] = useState(false);
  const [mediaPlaying, setMediaPlaying] = useState(true);

  const demoRanRef = useRef<{ phoneToPc: boolean; pcToPhone: boolean }>({
    phoneToPc: false,
    pcToPhone: false,
  });

  // Gentle single-pass preview once per tab when visible (settles cleanly; user can also interact!)
  useEffect(() => {
    if (!hasEntered || reducedMotion) return;

    if (tab === "phoneToPc" && !demoRanRef.current.phoneToPc) {
      demoRanRef.current.phoneToPc = true;
      const timers = [
        window.setTimeout(() => setSlideNum(4), 650),
        window.setTimeout(() => setSleepIdx(1), 1350),
      ];
      return () => timers.forEach((id) => window.clearTimeout(id));
    }

    if (tab === "pcToPhone" && !demoRanRef.current.pcToPhone) {
      demoRanRef.current.pcToPhone = true;
      const timers = [
        window.setTimeout(() => setRinger("vibrate"), 500),
        window.setTimeout(() => setTorchOn(true), 1050),
        window.setTimeout(() => setBrightness(76), 1600),
      ];
      return () => timers.forEach((id) => window.clearTimeout(id));
    }
  }, [hasEntered, tab, reducedMotion]);

  const slideWord = t("phoneToPc.mockSlideWord");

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

  const ringerIndex = ringer === "normal" ? 0 : ringer === "vibrate" ? 1 : 2;
  const sleepProgress = sleepIdx === 0 ? 0.28 : sleepIdx === 1 ? 0.56 : 0.92;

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
            <Smartphone size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>{t("tabPhoneToPc")}</span>
            <ArrowRight size={13} strokeWidth={2} className="bidir-tab-arrow" aria-hidden="true" />
            <Laptop size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === "pcToPhone"}
            className={tab === "pcToPhone" ? "bidir-tab active" : "bidir-tab"}
            onClick={() => setTab("pcToPhone")}
          >
            <Laptop size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>{t("tabPcToPhone")}</span>
            <ArrowRight size={13} strokeWidth={2} className="bidir-tab-arrow" aria-hidden="true" />
            <Smartphone size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Editorial 2-Column Panel (Hairline Rows Left + App-Faithful Interactive Preview Right) */}
      <div ref={panelRef} className="bidir-panel" role="tabpanel">
        {tab === "phoneToPc" ? (
          <>
            <div className="bidir-list">
              <div className="bidir-row">
                <div className="bidir-row-head">
                  <span className="bidir-icon" aria-hidden="true">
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
                  <span className="bidir-icon" aria-hidden="true">
                    <MousePointerClick size={16} strokeWidth={1.75} />
                  </span>
                  <h3>{t("phoneToPc.trackpad.title")}</h3>
                </div>
                <p>{t("phoneToPc.trackpad.description")}</p>
              </div>

              <div className="bidir-row">
                <div className="bidir-row-head">
                  <span className="bidir-icon" aria-hidden="true">
                    <Clock size={16} strokeWidth={1.75} />
                  </span>
                  <h3>{t("phoneToPc.power.title")}</h3>
                </div>
                <p>{t("phoneToPc.power.description")}</p>
              </div>
            </div>

            <div className="bidir-visual">
              <div className="bidir-mock-surface">
                <div className="bidir-mock-top">
                  <span className="bidir-mock-eyebrow">
                    <Presentation size={14} strokeWidth={1.8} className="stage-icon-accent" aria-hidden="true" />
                    <span>{t("phoneToPc.mockFocus")}</span>
                  </span>
                  <span className="bidir-mock-pill mono-data">{t("phoneToPc.mockAuto")}</span>
                </div>

                {/* Clean PC Slide Preview */}
                <div className="bidir-slide-preview">
                  <div className="bidir-slide-screen">
                    <span className="mono-data bidir-slide-counter">
                      {`${slideWord} ${slideNum} / 18`}
                    </span>
                    <div className="bidir-slide-lines" aria-hidden="true">
                      <span style={{ width: `${64 + ((slideNum * 7) % 24)}%` }} />
                      <span style={{ width: `${42 + ((slideNum * 11) % 28)}%` }} />
                    </div>
                  </div>
                  <div className="bidir-progress-track" aria-hidden="true">
                    <span
                      className="bidir-progress-fill"
                      style={{ transform: `scaleX(${slideNum / 18})` }}
                    />
                  </div>
                </div>

                {/* Real Android PresentationButton Asymmetric Pair (35% / 65%) */}
                <div className="bidir-slide-controls">
                  <button
                    type="button"
                    className="bidir-slide-btn secondary"
                    onClick={() => setSlideNum((n) => (n <= 1 ? 18 : n - 1))}
                  >
                    <ArrowLeft size={14} strokeWidth={2} aria-hidden="true" />
                    <span>{t("phoneToPc.mockPrev")}</span>
                  </button>
                  <button
                    type="button"
                    className="bidir-slide-btn primary"
                    onClick={() => setSlideNum((n) => (n >= 18 ? 1 : n + 1))}
                  >
                    <span>{t("phoneToPc.mockNext")}</span>
                    <ArrowRight size={14} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                </div>

                <div className="bidir-mock-divider" aria-hidden="true" />

                {/* Real Sleep Timer Selector (15m / 30m / 60m) */}
                <div className="bidir-sleep-block">
                  <div className="bidir-sleep-strip">
                    <div className="bidir-sleep-label">
                      <Moon size={13} strokeWidth={1.8} className="stage-icon-accent" aria-hidden="true" />
                      <span>{t("phoneToPc.mockSleepTitle")}</span>
                    </div>
                    <div className="bidir-sleep-chips-track mono-data" role="group" aria-label={t("phoneToPc.mockSleepTitle")}>
                      <span
                        className="bidir-sleep-active-bg"
                        style={{ transform: `translateX(${sleepIdx * 100}%)` }}
                        aria-hidden="true"
                      />
                      {SLEEP_OPTIONS.map((mins, idx) => (
                        <button
                          key={mins}
                          type="button"
                          className={sleepIdx === idx ? "active" : ""}
                          aria-pressed={sleepIdx === idx}
                          onClick={() => setSleepIdx(idx as 0 | 1 | 2)}
                        >
                          {`${mins}m`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="bidir-progress-track subtle" aria-hidden="true">
                    <span
                      className="bidir-progress-fill"
                      style={{ transform: `scaleX(${sleepProgress})` }}
                    />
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
                  <span className="bidir-icon" aria-hidden="true">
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
                  <span className="bidir-icon" aria-hidden="true">
                    <Music size={16} strokeWidth={1.75} />
                  </span>
                  <h3>{t("pcToPhone.media.title")}</h3>
                </div>
                <p>{t("pcToPhone.media.description")}</p>
              </div>

              <div className="bidir-row">
                <div className="bidir-row-head">
                  <span className="bidir-icon" aria-hidden="true">
                    <Phone size={16} strokeWidth={1.75} />
                  </span>
                  <h3>{t("pcToPhone.dial.title")}</h3>
                </div>
                <p>{t("pcToPhone.dial.description")}</p>
              </div>
            </div>

            <div className="bidir-visual">
              <div className="bidir-mock-surface">
                <div className="bidir-mock-top">
                  <span className="bidir-mock-eyebrow">
                    <Smartphone size={14} strokeWidth={1.8} className="stage-icon-accent" aria-hidden="true" />
                    <span>{t("pcToPhone.mockHeading")}</span>
                  </span>
                  <span className="bidir-mock-live">
                    <span className="status-led" aria-hidden="true" />
                    <span>{t("pcToPhone.mockLive")}</span>
                  </span>
                </div>

                {/* Real Desktop ShortcutsScreen Sound Profile Segmented Bar */}
                <div className="bidir-ringer-mock" role="radiogroup" aria-label={t("pcToPhone.mockHeading")}>
                  <span
                    className="bidir-ringer-active-bg"
                    style={{ transform: `translateX(${ringerIndex * 100}%)` }}
                    aria-hidden="true"
                  />
                  {(
                    [
                      { id: "normal", label: t("pcToPhone.mockNormal"), Icon: Volume2 },
                      { id: "vibrate", label: t("pcToPhone.mockVibrate"), Icon: Vibrate },
                      { id: "silent", label: t("pcToPhone.mockSilent"), Icon: VolumeX },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={ringer === id}
                      className={ringer === id ? "active" : ""}
                      onClick={() => setRinger(id)}
                    >
                      <Icon size={12} strokeWidth={1.75} aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {/* Inset Grouped Hardware Rows with 1px Hairline Dividers */}
                <div className="bidir-mini-rows">
                  <div className="bidir-mini-row">
                    <span>
                      <Flashlight
                        size={14}
                        strokeWidth={1.75}
                        className={torchOn ? "stage-icon-accent" : "stage-icon-muted"}
                        aria-hidden="true"
                      />
                      {t("pcToPhone.mockTorch")}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={torchOn}
                      aria-label={t("pcToPhone.mockTorch")}
                      className={torchOn ? "stage-mini-switch on" : "stage-mini-switch"}
                      onClick={() => setTorchOn((v) => !v)}
                    >
                      <span className="stage-mini-switch-thumb" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="bidir-mini-row bidir-bright-row">
                    <span>
                      <Sun size={14} strokeWidth={1.75} className="stage-icon-accent" aria-hidden="true" />
                      {t("pcToPhone.mockBrightness")}
                    </span>
                    <button
                      type="button"
                      className="bidir-bright-slider-wrap"
                      aria-label={t("pcToPhone.mockBrightness")}
                      onClick={() => setBrightness((v) => (v < 60 ? 76 : v < 90 ? 100 : 35))}
                    >
                      <span className="stage-slider-track" aria-hidden="true">
                        <span
                          className="stage-slider-fill"
                          style={{ transform: `scaleX(${brightness / 100})` }}
                        />
                        <span
                          className="stage-slider-thumb-rail"
                          style={{ transform: `translateX(${brightness}%)` }}
                        >
                          <span className="stage-slider-thumb" />
                        </span>
                      </span>
                      <span className="mono-data bidir-bright-val">{`${brightness}%`}</span>
                    </button>
                  </div>

                  <div className="bidir-mini-row">
                    <span>
                      <BellRing
                        size={14}
                        strokeWidth={1.75}
                        className={ringing ? "stage-icon-accent" : "stage-icon-muted"}
                        aria-hidden="true"
                      />
                      {t("pcToPhone.mockFindPhone")}
                    </span>
                    <button
                      type="button"
                      className={ringing ? "bidir-mini-btn active" : "bidir-mini-btn"}
                      aria-pressed={ringing}
                      onClick={() => setRinging((v) => !v)}
                    >
                      {t("pcToPhone.mockRing")}
                    </button>
                  </div>
                </div>

                <div className="bidir-mock-divider" aria-hidden="true" />

                {/* Real AndroidMediaCard Strip (clean icon badge — zero bouncing equalizer!) */}
                <div className="bidir-phone-media-strip">
                  <div className="bidir-phone-media-info">
                    <span className={mediaPlaying ? "bidir-media-badge active" : "bidir-media-badge"} aria-hidden="true">
                      <Music size={14} strokeWidth={1.75} />
                    </span>
                    <div>
                      <strong>{t("pcToPhone.mockMediaTrack")}</strong>
                      <small>{t("pcToPhone.mockMediaApp")}</small>
                    </div>
                  </div>
                  <div className="bidir-phone-media-btns">
                    <SkipBack size={13} strokeWidth={1.8} aria-hidden="true" />
                    <button
                      type="button"
                      className="bidir-play-dot"
                      aria-label={t("pcToPhone.mockMediaTrack")}
                      aria-pressed={mediaPlaying}
                      onClick={() => setMediaPlaying((v) => !v)}
                    >
                      {mediaPlaying ? (
                        <Pause size={11} strokeWidth={2.2} fill="currentColor" aria-hidden="true" />
                      ) : (
                        <Play size={11} strokeWidth={2.2} fill="currentColor" aria-hidden="true" />
                      )}
                    </button>
                    <SkipForward size={13} strokeWidth={1.8} aria-hidden="true" />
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
