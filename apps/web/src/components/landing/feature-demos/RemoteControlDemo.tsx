"use client";

import { useCallback, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Presentation,
  SkipBack,
  SkipForward,
  Volume2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

type RemoteSceneIndex = 0 | 1 | 2;

export function RemoteControlDemo() {
  const t = useTranslations("Home.daily.remote");
  const rootRef = useRef<HTMLDivElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const volRef = useRef<HTMLSpanElement>(null);
  const reducedMotionRef = useRef(false);

  const [activeScene, setActiveScene] = useState<RemoteSceneIndex>(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [gestureStep, setGestureStep] = useState<"move" | "scroll">("move");
  const [slideNum, setSlideNum] = useState<3 | 4 | 5>(3);

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;

      const writeVol = (v: number) => {
        if (volRef.current) volRef.current.textContent = `${Math.round(v)}%`;
      };

      const mm = gsap.matchMedia();
      mm.add(
        {
          all: "(min-width: 0px)",
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const reduceMotion = Boolean(context.conditions?.reduceMotion);
          reducedMotionRef.current = reduceMotion;

          gsap.set("[data-rm-scene]", { autoAlpha: 0, y: 10 });
          gsap.set("[data-rm-tab-fill]", { scaleX: 0, transformOrigin: "left center" });
          gsap.set("[data-rm-vol-fill]", { scaleX: 0.36, transformOrigin: "left center" });
          gsap.set("[data-rm-vol-thumb]", { xPercent: 36 });
          gsap.set("[data-rm-eq]", { scaleY: 0.35, transformOrigin: "bottom center" });
          gsap.set("[data-rm-finger-a]", { autoAlpha: 0, x: -28, y: 8 });
          gsap.set("[data-rm-finger-b]", { autoAlpha: 0, x: 14, y: 16 });
          gsap.set("[data-rm-pc-cursor]", { x: -34, y: 6, scale: 1 });
          gsap.set("[data-rm-pc-ripple]", { autoAlpha: 0, scale: 0.4 });
          gsap.set("[data-rm-pc-scroll]", { y: 0 });
          gsap.set("[data-rm-slide-track]", { xPercent: 0 });
          writeVol(36);

          const volProxy = { v: 36 };
          const sceneDur = 4.0;

          const tl = gsap.timeline({
            repeat: reduceMotion ? 0 : -1,
            paused: true,
            defaults: { ease: "power3.out" },
          });

          // ---- SCENE 0: Media Player & Live Volume Control ----
          tl.addLabel("r0", 0);
          tl.call(() => {
            setActiveScene(0);
            setIsPlaying(false);
            volProxy.v = 36;
            writeVol(36);
          }, undefined, "r0");
          tl.set("[data-rm-tab-fill]", { scaleX: 0 }, "r0");
          tl.set("[data-rm-scene]", { autoAlpha: 0, y: 10 }, "r0");
          tl.set("[data-rm-vol-fill]", { scaleX: 0.36 }, "r0");
          tl.set("[data-rm-vol-thumb]", { xPercent: 36 }, "r0");
          tl.fromTo("[data-rm-tab-fill='0']", { scaleX: 0 }, { scaleX: 1, duration: sceneDur, ease: "none" }, "r0");
          tl.to("[data-rm-scene='0']", { autoAlpha: 1, y: 0, duration: 0.34, force3D: true }, "r0+=0.05");

          // Press Play -> Equalizer pulses & volume glides 36% -> 78%
          tl.to("[data-rm-play]", { scale: 0.9, duration: 0.11 }, "r0+=0.38");
          tl.call(() => setIsPlaying(true), undefined, "r0+=0.48");
          tl.to("[data-rm-play]", { scale: 1, duration: 0.18, ease: "back.out(1.8)" }, "r0+=0.5");

          // Equalizer bars bounce smoothly via pure scaleY
          tl.to("[data-rm-eq='0']", { scaleY: 0.95, duration: 0.32, repeat: 7, yoyo: true, ease: "sine.inOut" }, "r0+=0.52");
          tl.to("[data-rm-eq='1']", { scaleY: 0.85, duration: 0.28, repeat: 8, yoyo: true, ease: "sine.inOut" }, "r0+=0.6");
          tl.to("[data-rm-eq='2']", { scaleY: 1, duration: 0.36, repeat: 6, yoyo: true, ease: "sine.inOut" }, "r0+=0.56");
          tl.to("[data-rm-eq='3']", { scaleY: 0.72, duration: 0.3, repeat: 7, yoyo: true, ease: "sine.inOut" }, "r0+=0.65");

          tl.fromTo(
            volProxy,
            { v: 36 },
            {
              v: 78,
              duration: 1.55,
              ease: "power2.inOut",
              immediateRender: false,
              onUpdate: () => writeVol(volProxy.v),
            },
            "r0+=0.95",
          );
          tl.fromTo(
            "[data-rm-vol-fill]",
            { scaleX: 0.36 },
            { scaleX: 0.78, duration: 1.55, ease: "power2.inOut", immediateRender: false },
            "r0+=0.95",
          );
          tl.fromTo(
            "[data-rm-vol-thumb]",
            { xPercent: 36 },
            { xPercent: 78, duration: 1.55, ease: "power2.inOut", immediateRender: false },
            "r0+=0.95",
          );
          tl.addLabel("r0Peak", "r0+=2.7");
          tl.to("[data-rm-scene='0']", { autoAlpha: 0, y: -8, duration: 0.28, ease: "power2.in" }, "r0+=3.65");

          // ---- SCENE 1: Trackpad (1-Finger Move + Click, then 2-Finger Scroll) ----
          const r1 = sceneDur;
          tl.addLabel("r1", r1);
          tl.call(() => {
            setActiveScene(1);
            setGestureStep("move");
          }, undefined, "r1");
          tl.set("[data-rm-tab-fill]", { scaleX: 0 }, "r1");
          tl.set("[data-rm-tab-fill='0']", { scaleX: 1 }, "r1");
          tl.set("[data-rm-finger-a]", { autoAlpha: 0, x: -30, y: 10 }, "r1");
          tl.set("[data-rm-finger-b]", { autoAlpha: 0, x: 14, y: 16 }, "r1");
          tl.set("[data-rm-pc-cursor]", { x: -34, y: 8, scale: 1 }, "r1");
          tl.set("[data-rm-pc-scroll]", { y: 0 }, "r1");
          tl.fromTo("[data-rm-tab-fill='1']", { scaleX: 0 }, { scaleX: 1, duration: sceneDur, ease: "none" }, "r1");
          tl.to("[data-rm-scene='1']", { autoAlpha: 1, y: 0, duration: 0.34, force3D: true }, "r1+=0.05");

          // Part 1: 1-finger move + tap click
          tl.to("[data-rm-finger-a]", { autoAlpha: 1, duration: 0.2 }, "r1+=0.25");
          tl.to("[data-rm-finger-a]", { x: 20, y: -8, duration: 0.85, ease: "power2.inOut", force3D: true }, "r1+=0.35");
          tl.to("[data-rm-pc-cursor]", { x: 26, y: -6, duration: 0.85, ease: "power2.inOut", force3D: true }, "r1+=0.35");
          tl.to("[data-rm-pc-cursor]", { scale: 0.86, duration: 0.1 }, "r1+=1.25");
          tl.fromTo(
            "[data-rm-pc-ripple]",
            { autoAlpha: 0.8, scale: 0.4 },
            { autoAlpha: 0, scale: 2.1, duration: 0.42, ease: "power2.out", immediateRender: false },
            "r1+=1.26",
          );
          tl.to("[data-rm-pc-cursor]", { scale: 1, duration: 0.14 }, "r1+=1.36");

          // Part 2: 2-finger vertical scroll
          tl.call(() => setGestureStep("scroll"), undefined, "r1+=1.75");
          tl.set("[data-rm-finger-a]", { x: -12, y: 14 }, "r1+=1.75");
          tl.set("[data-rm-finger-b]", { x: 12, y: 14 }, "r1+=1.75");
          tl.to("[data-rm-finger-b]", { autoAlpha: 1, duration: 0.18 }, "r1+=1.78");
          tl.to(
            "[data-rm-finger-a], [data-rm-finger-b]",
            { y: -14, duration: 1.05, ease: "power2.inOut", force3D: true },
            "r1+=1.92",
          );
          tl.to(
            "[data-rm-pc-scroll]",
            { y: -26, duration: 1.05, ease: "power2.inOut", force3D: true },
            "r1+=1.92",
          );
          tl.addLabel("r1Peak", "r1+=2.9");
          tl.to("[data-rm-scene='1']", { autoAlpha: 0, y: -8, duration: 0.28, ease: "power2.in" }, "r1+=3.65");

          // ---- SCENE 2: Presentation Slide Clicker ----
          const r2 = sceneDur * 2;
          tl.addLabel("r2", r2);
          tl.call(() => {
            setActiveScene(2);
            setSlideNum(3);
          }, undefined, "r2");
          tl.set("[data-rm-tab-fill]", { scaleX: 0 }, "r2");
          tl.set("[data-rm-tab-fill='0'], [data-rm-tab-fill='1']", { scaleX: 1 }, "r2");
          tl.set("[data-rm-slide-track]", { xPercent: 0 }, "r2");
          tl.fromTo("[data-rm-tab-fill='2']", { scaleX: 0 }, { scaleX: 1, duration: sceneDur, ease: "none" }, "r2");
          tl.to("[data-rm-scene='2']", { autoAlpha: 1, y: 0, duration: 0.34, force3D: true }, "r2+=0.05");

          // Click Next -> Slide 4
          tl.to("[data-rm-next-btn]", { scale: 0.92, duration: 0.1 }, "r2+=0.85");
          tl.to("[data-rm-next-btn]", { scale: 1, duration: 0.16 }, "r2+=0.96");
          tl.call(() => setSlideNum(4), undefined, "r2+=0.92");
          tl.to("[data-rm-slide-track]", { xPercent: -33.333, duration: 0.48, ease: "power3.out", force3D: true }, "r2+=0.92");

          // Click Next -> Slide 5
          tl.to("[data-rm-next-btn]", { scale: 0.92, duration: 0.1 }, "r2+=2.15");
          tl.to("[data-rm-next-btn]", { scale: 1, duration: 0.16 }, "r2+=2.26");
          tl.call(() => setSlideNum(5), undefined, "r2+=2.22");
          tl.to("[data-rm-slide-track]", { xPercent: -66.666, duration: 0.48, ease: "power3.out", force3D: true }, "r2+=2.22");

          tl.addLabel("r2Peak", "r2+=2.85");
          tl.to("[data-rm-scene='2']", { autoAlpha: 0, y: -8, duration: 0.28, ease: "power2.in" }, "r2+=3.65");

          tlRef.current = tl;

          if (reduceMotion) {
            tl.seek("r0Peak");
            tl.pause();
            writeVol(78);
            setIsPlaying(true);
          } else {
            ScrollTrigger.create({
              trigger: root,
              start: "top bottom",
              end: "bottom top",
              onEnter: () => tl.play(),
              onEnterBack: () => tl.play(),
              onLeave: () => tl.pause(),
              onLeaveBack: () => tl.pause(),
            });
          }

          return () => {
            tl.kill();
            tlRef.current = null;
          };
        },
        root,
      );

      return () => mm.revert();
    },
    { scope: rootRef },
  );

  const handleTabClick = useCallback((index: RemoteSceneIndex) => {
    const tl = tlRef.current;
    setActiveScene(index);
    if (!tl) return;
    if (reducedMotionRef.current) {
      tl.seek(`r${index}Peak`);
      tl.pause();
      if (index === 0) {
        setIsPlaying(true);
        if (volRef.current) volRef.current.textContent = "78%";
      } else if (index === 1) {
        setGestureStep("scroll");
      } else {
        setSlideNum(5);
      }
    } else {
      tl.seek(`r${index}`);
      if (index === 0 && volRef.current) volRef.current.textContent = "36%";
      if (index === 2) setSlideNum(3);
      tl.play();
    }
  }, []);

  const tabs = [t("tabMedia"), t("tabTrackpad"), t("tabSlides")] as const;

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
              onClick={() => handleTabClick(idx)}
            >
              <span className="demo-tab-head">
                <span className="demo-tab-num mono-data">{numPart}</span>
                {wordPart ? <span className="demo-tab-sep" aria-hidden> · </span> : null}
                {wordPart ? <span className="demo-tab-word">{wordPart}</span> : null}
              </span>
              <span className="demo-scene-track" aria-hidden>
                <span className="demo-scene-fill" data-rm-tab-fill={idx} />
              </span>
            </button>
          );
        })}
      </div>

      {/* Dedicated Single-Scene Viewport (1 Feature at a Time) */}
      <div className="demo-scene-viewport demo-scene-viewport-tall">
        {/* Scene 0: PC Media Player + Equalizer + Live Volume */}
        <div className="demo-scene-pane" data-rm-scene="0" aria-hidden={activeScene !== 0}>
          <div className="demo-rm-media">
            <div className="demo-rm-media-top">
              <div className="demo-rm-eq" aria-hidden>
                <span data-rm-eq="0" />
                <span data-rm-eq="1" />
                <span data-rm-eq="2" />
                <span data-rm-eq="3" />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="demo-rm-track">{t("mockTrack")}</div>
                <div className="demo-rm-artist">{t("mockPlaying")}</div>
              </div>
              <div className="demo-rm-transport" aria-hidden>
                <SkipBack size={15} strokeWidth={1.75} color="var(--text-secondary)" />
                <span className="demo-rm-play-circle" data-rm-play>
                  {isPlaying ? (
                    <Pause size={14} strokeWidth={2.2} fill="currentColor" />
                  ) : (
                    <Play size={14} strokeWidth={2.2} fill="currentColor" />
                  )}
                </span>
                <SkipForward size={15} strokeWidth={1.75} color="var(--text-secondary)" />
              </div>
            </div>

            <div className="demo-rm-volume-row">
              <Volume2 size={15} strokeWidth={1.75} color="var(--text-muted)" aria-hidden />
              <div className="demo-rm-slider-track" aria-hidden>
                <div className="demo-rm-slider-fill" data-rm-vol-fill />
                <div className="demo-rm-slider-rail" data-rm-vol-thumb>
                  <span className="demo-rm-slider-thumb" />
                </div>
              </div>
              <span ref={volRef} className="mono-data demo-rm-vol-val">
                36%
              </span>
            </div>
          </div>
        </div>

        {/* Scene 1: Wireless Trackpad (1-Finger Click + 2-Finger Scroll) */}
        <div className="demo-scene-pane" data-rm-scene="1" aria-hidden={activeScene !== 1}>
          <div className="demo-rm-trackpad-wrap">
            {/* Synchronized Mini PC Monitor */}
            <div className="demo-rm-monitor" aria-hidden>
              <div className="demo-rm-monitor-content" data-rm-pc-scroll>
                <span className="demo-rm-doc-bar strong" />
                <span className="demo-rm-doc-bar" />
                <span className="demo-rm-doc-bar short" />
                <span className="demo-rm-doc-bar" />
                <span className="demo-rm-doc-bar short" />
              </div>
              <span className="demo-rm-pc-ripple" data-rm-pc-ripple />
              <svg
                className="demo-rm-pc-cursor"
                data-rm-pc-cursor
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

            {/* Matte Touch Surface */}
            <div className="demo-rm-pad" aria-hidden>
              <span className="demo-rm-finger" data-rm-finger-a />
              <span className="demo-rm-finger" data-rm-finger-b />
              <span className="mono-data demo-rm-gesture-hint">
                {gestureStep === "move" ? t("mockGestureMove") : t("mockGestureScroll")}
              </span>
            </div>
          </div>
        </div>

        {/* Scene 2: Presentation Slide Clicker */}
        <div className="demo-scene-pane" data-rm-scene="2" aria-hidden={activeScene !== 2}>
          <div className="demo-rm-slides-wrap">
            <div className="demo-rm-slide-viewport" aria-hidden>
              <div className="demo-rm-slide-track" data-rm-slide-track>
                {/* Slide 3: Bar Chart */}
                <div className="demo-rm-slide">
                  <span className="mono-data demo-rm-slide-kicker">03</span>
                  <div className="demo-rm-slide-bars">
                    <span style={{ height: "44%" }} />
                    <span style={{ height: "68%" }} />
                    <span style={{ height: "92%", background: "var(--accent-primary)" }} />
                    <span style={{ height: "76%" }} />
                  </div>
                </div>
                {/* Slide 4: Metric Focus */}
                <div className="demo-rm-slide">
                  <span className="mono-data demo-rm-slide-kicker">04</span>
                  <div className="demo-rm-slide-kpi">
                    <strong className="mono-data">3 ms</strong>
                    <span className="demo-rm-doc-bar short" />
                  </div>
                </div>
                {/* Slide 5: Roadmap Summary */}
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
                <Presentation size={15} strokeWidth={1.75} color="var(--accent-primary)" aria-hidden />
                <span>{t("mockSlideLabel")}</span>
                <span className="mono-data demo-rm-slide-num">
                  {t("mockSlideCounter")} {slideNum} {t("mockSlideOf")}
                </span>
              </span>
              <span className="demo-rm-slide-controls" aria-hidden>
                <span className="demo-rm-key" title={t("mockPrev")}>
                  <ChevronLeft size={14} strokeWidth={1.9} />
                </span>
                <span className="demo-rm-key active" data-rm-next-btn title={t("mockNext")}>
                  <ChevronRight size={14} strokeWidth={1.9} />
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
