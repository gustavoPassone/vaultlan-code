"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Music,
  Pause,
  Play,
  Presentation,
  SkipBack,
  SkipForward,
  Volume2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useInViewport, useReducedMotionPref } from "@/components/motion/useShowcaseLifecycle";

type RemoteSceneIndex = 0 | 1 | 2;

/**
 * Mirrors Android's real MediaCard, Trackpad, and Presentation Clicker.
 * Clean user-controlled tabs with discreet, interactive controls (zero bouncing equalizers
 * or continuous cursor/finger loops).
 */
export function RemoteControlDemo() {
  const t = useTranslations("Home.daily.remote");
  const rootRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotionPref();
  const { hasEntered } = useInViewport(rootRef, { threshold: 0.18 });

  const [activeScene, setActiveScene] = useState<RemoteSceneIndex>(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [volumePct, setVolumePct] = useState(56);
  const [gestureStep, setGestureStep] = useState<"move" | "scroll">("move");
  const [slideNum, setSlideNum] = useState<3 | 4 | 5>(3);

  const volPreviewedRef = useRef(false);
  useEffect(() => {
    if (!hasEntered || volPreviewedRef.current || reducedMotion) return;
    volPreviewedRef.current = true;
    const timer = window.setTimeout(() => setVolumePct(72), 650);
    return () => window.clearTimeout(timer);
  }, [hasEntered, reducedMotion]);

  // One calm gesture transition when opening Trackpad tab
  useEffect(() => {
    if (activeScene !== 1 || reducedMotion) return;
    const timer = window.setTimeout(() => setGestureStep("scroll"), 1100);
    return () => window.clearTimeout(timer);
  }, [activeScene, reducedMotion]);

  const tabs = [t("tabMedia"), t("tabTrackpad"), t("tabSlides")] as const;
  const slideOffset = slideNum === 3 ? 0 : slideNum === 4 ? -33.333 : -66.666;

  return (
    <div ref={rootRef} className="feature-visual-frame demo-multi-frame">
      {/* Clean 3-Part Module Switcher */}
      <div className="demo-scene-tabs" role="tablist">
        {tabs.map((label, i) => {
          const idx = i as RemoteSceneIndex;
          const [numPart, ...rest] = label.split(" · ");
          const wordPart = rest.join(" · ");
          return (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={activeScene === idx}
              className={activeScene === idx ? "demo-scene-tab active" : "demo-scene-tab"}
              onClick={() => {
                setActiveScene(idx);
                if (idx === 1) setGestureStep("move");
              }}
            >
              <span className="demo-tab-head">
                <span className="demo-tab-num mono-data">{numPart}</span>
                {wordPart ? <span className="demo-tab-sep" aria-hidden="true"> · </span> : null}
                {wordPart ? <span className="demo-tab-word">{wordPart}</span> : null}
              </span>
            </button>
          );
        })}
      </div>

      {/* Dedicated Single-Scene Viewport */}
      <div className="demo-scene-viewport demo-scene-viewport-tall">
        {/* Scene 0: Real Android MediaCard (clean icon badge — zero bouncing equalizer!) */}
        <div className="demo-scene-pane" data-active={activeScene === 0} aria-hidden={activeScene !== 0}>
          <div className="demo-rm-media">
            <div className="demo-rm-media-top">
              <span className={isPlaying ? "demo-rm-music-well active" : "demo-rm-music-well"} aria-hidden="true">
                <Music size={16} strokeWidth={1.75} />
              </span>
              <div className="demo-rm-track-copy">
                <div className="demo-rm-track">{t("mockTrack")}</div>
                <div className="demo-rm-artist">{t("mockPlaying")}</div>
              </div>
              <div className="demo-rm-transport">
                <SkipBack size={15} strokeWidth={1.75} className="stage-icon-muted" aria-hidden="true" />
                <button
                  type="button"
                  className="demo-rm-play-circle"
                  aria-label={t("mockTrack")}
                  aria-pressed={isPlaying}
                  tabIndex={activeScene === 0 ? 0 : -1}
                  onClick={() => setIsPlaying((v) => !v)}
                >
                  {isPlaying ? (
                    <Pause size={14} strokeWidth={2.2} fill="currentColor" aria-hidden="true" />
                  ) : (
                    <Play size={14} strokeWidth={2.2} fill="currentColor" aria-hidden="true" />
                  )}
                </button>
                <SkipForward size={15} strokeWidth={1.75} className="stage-icon-muted" aria-hidden="true" />
              </div>
            </div>

            <button
              type="button"
              className="demo-rm-volume-row"
              aria-label={t("tabMedia")}
              tabIndex={activeScene === 0 ? 0 : -1}
              onClick={() => setVolumePct((v) => (v < 50 ? 72 : v < 85 ? 92 : 36))}
            >
              <Volume2 size={15} strokeWidth={1.75} className="stage-icon-muted" aria-hidden="true" />
              <span className="demo-rm-slider-track" aria-hidden="true">
                <span
                  className="demo-rm-slider-fill"
                  style={{ transform: `scaleX(${volumePct / 100})` }}
                />
                <span
                  className="demo-rm-slider-rail"
                  style={{ transform: `translateX(${volumePct}%)` }}
                >
                  <span className="demo-rm-slider-thumb" />
                </span>
              </span>
              <span className="mono-data demo-rm-vol-val">{`${volumePct}%`}</span>
            </button>
          </div>
        </div>

        {/* Scene 1: Wireless Trackpad (Calm 1-step cursor & scroll preview) */}
        <div className="demo-scene-pane" data-active={activeScene === 1} aria-hidden={activeScene !== 1}>
          <div className="demo-rm-trackpad-wrap">
            <div className="demo-rm-monitor" aria-hidden="true">
              <div
                className="demo-rm-monitor-content"
                style={{ transform: `translateY(${gestureStep === "scroll" ? "-18px" : "0px"})` }}
              >
                <span className="demo-rm-doc-bar strong" />
                <span className="demo-rm-doc-bar" />
                <span className="demo-rm-doc-bar short" />
                <span className="demo-rm-doc-bar" />
                <span className="demo-rm-doc-bar short" />
              </div>
              <svg
                className="demo-rm-pc-cursor"
                style={{
                  transform:
                    gestureStep === "scroll"
                      ? "translate(18px, -4px)"
                      : "translate(-18px, 6px)",
                }}
                width="14"
                height="16"
                viewBox="0 0 22 24"
                fill="none"
              >
                <path
                  d="M3.2 2.4L18.4 12.1L11.6 13.7L14.8 20.1L12.1 21.4L8.9 15L4.1 18.8L3.2 2.4Z"
                  fill="var(--accent-primary)"
                  stroke="var(--bg-surface)"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            <button
              type="button"
              className="demo-rm-pad"
              tabIndex={activeScene === 1 ? 0 : -1}
              onClick={() => setGestureStep((s) => (s === "move" ? "scroll" : "move"))}
            >
              <span className="demo-rm-fingers" data-mode={gestureStep} aria-hidden="true">
                <span className="demo-rm-finger-dot" />
                <span className="demo-rm-finger-dot second" />
              </span>
              <span className="mono-data demo-rm-gesture-hint">
                {gestureStep === "move" ? t("mockGestureMove") : t("mockGestureScroll")}
              </span>
            </button>
          </div>
        </div>

        {/* Scene 2: Presentation Slide Clicker (Interactive Anterior / Próximo) */}
        <div className="demo-scene-pane" data-active={activeScene === 2} aria-hidden={activeScene !== 2}>
          <div className="demo-rm-slides-wrap">
            <div className="demo-rm-slide-viewport" aria-hidden="true">
              <div
                className="demo-rm-slide-track"
                style={{ transform: `translateX(${slideOffset}%)` }}
              >
                <div className="demo-rm-slide">
                  <span className="mono-data demo-rm-slide-kicker">03</span>
                  <div className="demo-rm-slide-bars">
                    <span style={{ height: "44%" }} />
                    <span style={{ height: "68%" }} />
                    <span style={{ height: "92%", background: "var(--accent-primary)" }} />
                    <span style={{ height: "76%" }} />
                  </div>
                </div>
                <div className="demo-rm-slide">
                  <span className="mono-data demo-rm-slide-kicker">04</span>
                  <div className="demo-rm-slide-kpi">
                    <strong className="mono-data">3 ms</strong>
                    <span className="demo-rm-doc-bar short" />
                  </div>
                </div>
                <div className="demo-rm-slide">
                  <span className="mono-data demo-rm-slide-kicker">05</span>
                  <div className="demo-rm-slide-list">
                    <span className="demo-rm-doc-bar strong" />
                    <span className="demo-rm-doc-bar" />
                    <span className="demo-rm-doc-bar short" />
                  </div>
                </div>
              </div>
            </div>

            <div className="demo-rm-slide-bar">
              <span className="demo-rm-slide-meta">
                <Presentation size={15} strokeWidth={1.75} className="stage-icon-accent" aria-hidden="true" />
                <span>{t("mockSlideLabel")}</span>
                <span className="mono-data demo-rm-slide-num">
                  {t("mockSlideCounter")} {slideNum} {t("mockSlideOf")}
                </span>
              </span>
              <span className="demo-rm-slide-controls">
                <button
                  type="button"
                  className="demo-rm-key"
                  aria-label={t("mockPrev")}
                  title={t("mockPrev")}
                  tabIndex={activeScene === 2 ? 0 : -1}
                  onClick={() => setSlideNum((n) => (n === 3 ? 5 : ((n - 1) as 3 | 4 | 5)))}
                >
                  <ChevronLeft size={14} strokeWidth={1.9} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="demo-rm-key active"
                  aria-label={t("mockNext")}
                  title={t("mockNext")}
                  tabIndex={activeScene === 2 ? 0 : -1}
                  onClick={() => setSlideNum((n) => (n === 5 ? 3 : ((n + 1) as 3 | 4 | 5)))}
                >
                  <ChevronRight size={14} strokeWidth={1.9} aria-hidden="true" />
                </button>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
