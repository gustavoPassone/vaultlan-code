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
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

type DirectionTab = "phoneToPc" | "pcToPhone";

export function BidirectionalControlSection() {
  const t = useTranslations("Home.bidirectional");
  const [tab, setTab] = useState<DirectionTab>("phoneToPc");
  const panelRef = useRef<HTMLDivElement>(null);

  // Direct DOM refs for 60fps numeric updates (zero React re-renders per frame)
  const slideCounterRef = useRef<HTMLSpanElement>(null);
  const brightnessValRef = useRef<HTMLSpanElement>(null);

  const slideWord = t("phoneToPc.mockSlideWord");

  useGSAP(
    () => {
      const panel = panelRef.current;
      if (!panel) return;

      const mm = gsap.matchMedia();
      mm.add(
        {
          all: "(min-width: 0px)",
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const reduceMotion = Boolean(context.conditions?.reduceMotion);

          // Subtle tab switch entrance (GPU transform + opacity only)
          if (!reduceMotion) {
            gsap.fromTo(
              panel,
              { opacity: 0, y: 8 },
              { opacity: 1, y: 0, duration: 0.2, ease: "power3.out", clearProps: "transform,opacity" },
            );
          }

          if (tab === "phoneToPc") {
            const setSlide = (num: number) => {
              if (slideCounterRef.current) {
                slideCounterRef.current.textContent = `${slideWord} ${num} / 18`;
              }
            };
            setSlide(3);

            gsap.set("[data-bidir-slide-bar]", { scaleX: 3 / 18, transformOrigin: "left center" });
            gsap.set("[data-bidir-signal]", { autoAlpha: 0, xPercent: -100 });
            gsap.set("[data-bidir-sleep-bar]", { scaleX: 0.35, transformOrigin: "left center" });
            gsap.set("[data-bidir-sleep-pill]", { xPercent: 0 });
            gsap.set("[data-bidir-ring-ripple]", { autoAlpha: 0, scale: 0.8 });

            const tl = gsap.timeline({
              repeat: reduceMotion ? 0 : -1,
              paused: true,
              defaults: { ease: "power3.out" },
            });

            // 1. Tap Next Slide -> pulse travels -> PC advances Slide 3 -> 4
            tl.call(() => setSlide(3), undefined, 0);
            tl.set("[data-bidir-slide-bar]", { scaleX: 3 / 18 }, 0);
            tl.set("[data-bidir-sleep-pill]", { xPercent: 0 }, 0);
            tl.set("[data-bidir-sleep-bar]", { scaleX: 0.25 }, 0);

            tl.to("[data-bidir-btn-next]", { scale: 0.94, duration: 0.11, ease: "power2.out" }, 0.45);
            tl.fromTo(
              "[data-bidir-ring-ripple]",
              { autoAlpha: 0.75, scale: 0.86 },
              { autoAlpha: 0, scale: 1.14, duration: 0.45, ease: "power2.out", immediateRender: false },
              0.52,
            );
            tl.to("[data-bidir-btn-next]", { scale: 1, duration: 0.16 }, 0.56);
            tl.fromTo(
              "[data-bidir-signal]",
              { autoAlpha: 0, xPercent: -110 },
              { autoAlpha: 1, xPercent: 110, duration: 0.55, ease: "power2.inOut", immediateRender: false },
              0.55,
            );
            tl.set("[data-bidir-signal]", { autoAlpha: 0 }, 1.12);
            tl.to("[data-bidir-slide-card]", { x: -10, autoAlpha: 0.25, duration: 0.14, ease: "power2.in" }, 0.82);
            tl.call(() => setSlide(4), undefined, 0.96);
            tl.fromTo(
              "[data-bidir-slide-card]",
              { x: 14, autoAlpha: 0.25 },
              { x: 0, autoAlpha: 1, duration: 0.28, immediateRender: false },
              0.96,
            );
            tl.to("[data-bidir-slide-bar]", { scaleX: 6 / 18, duration: 0.35 }, 0.96);

            // 2. Sleep timer glides 15m -> 30m
            tl.to("[data-bidir-sleep-pill]", { xPercent: 100, duration: 0.36, ease: "power2.inOut" }, 1.55);
            tl.to("[data-bidir-sleep-bar]", { scaleX: 0.62, duration: 0.45, ease: "power2.inOut" }, 1.55);

            // 3. Second tap Next Slide -> Slide 4 -> 5
            tl.to("[data-bidir-btn-next]", { scale: 0.94, duration: 0.11, ease: "power2.out" }, 2.35);
            tl.fromTo(
              "[data-bidir-ring-ripple]",
              { autoAlpha: 0.75, scale: 0.86 },
              { autoAlpha: 0, scale: 1.14, duration: 0.45, ease: "power2.out", immediateRender: false },
              2.42,
            );
            tl.to("[data-bidir-btn-next]", { scale: 1, duration: 0.16 }, 2.46);
            tl.fromTo(
              "[data-bidir-signal]",
              { autoAlpha: 0, xPercent: -110 },
              { autoAlpha: 1, xPercent: 110, duration: 0.55, ease: "power2.inOut", immediateRender: false },
              2.45,
            );
            tl.set("[data-bidir-signal]", { autoAlpha: 0 }, 3.02);
            tl.to("[data-bidir-slide-card]", { x: -10, autoAlpha: 0.25, duration: 0.14, ease: "power2.in" }, 2.72);
            tl.call(() => setSlide(5), undefined, 2.86);
            tl.fromTo(
              "[data-bidir-slide-card]",
              { x: 14, autoAlpha: 0.25 },
              { x: 0, autoAlpha: 1, duration: 0.28, immediateRender: false },
              2.86,
            );
            tl.to("[data-bidir-slide-bar]", { scaleX: 10 / 18, duration: 0.35 }, 2.86);

            // 4. Sleep timer glides 30m -> 60m, then Previous tap loops cleanly back to Slide 3 & 15m
            tl.to("[data-bidir-sleep-pill]", { xPercent: 200, duration: 0.36, ease: "power2.inOut" }, 3.45);
            tl.to("[data-bidir-sleep-bar]", { scaleX: 0.95, duration: 0.45, ease: "power2.inOut" }, 3.45);

            tl.addLabel("peak", 3.6);

            tl.to("[data-bidir-btn-prev]", { scale: 0.94, duration: 0.11, ease: "power2.out" }, 4.25);
            tl.to("[data-bidir-btn-prev]", { scale: 1, duration: 0.16 }, 4.36);
            tl.to("[data-bidir-slide-card]", { x: 10, autoAlpha: 0.25, duration: 0.14, ease: "power2.in" }, 4.42);
            tl.call(() => setSlide(3), undefined, 4.56);
            tl.fromTo(
              "[data-bidir-slide-card]",
              { x: -12, autoAlpha: 0.25 },
              { x: 0, autoAlpha: 1, duration: 0.28, immediateRender: false },
              4.56,
            );
            tl.to("[data-bidir-slide-bar]", { scaleX: 3 / 18, duration: 0.35 }, 4.56);
            tl.to("[data-bidir-sleep-pill]", { xPercent: 0, duration: 0.4, ease: "power2.inOut" }, 4.65);
            tl.to("[data-bidir-sleep-bar]", { scaleX: 0.25, duration: 0.4, ease: "power2.inOut" }, 4.65);
            tl.to({}, { duration: 0.45 });

            if (reduceMotion) {
              tl.seek("peak");
              tl.pause();
            } else {
              const st = ScrollTrigger.create({
                trigger: panel,
                start: "top bottom",
                end: "bottom top",
                onEnter: () => tl.play(),
                onEnterBack: () => tl.play(),
                onLeave: () => tl.pause(),
                onLeaveBack: () => tl.pause(),
              });
              if (ScrollTrigger.isInViewport(panel)) tl.play();
              return () => {
                st.kill();
                tl.kill();
              };
            }
            return () => tl.kill();
          }

          // ==========================================================
          // TAB 2 (pcToPhone): Sound Profile + Torch + Brightness + Ring + Eq
          // ==========================================================
          const setBrightness = (val: number) => {
            if (brightnessValRef.current) {
              brightnessValRef.current.textContent = `${Math.round(val)}%`;
            }
          };
          const brightProxy = { v: 45 };
          setBrightness(45);

          gsap.set("[data-pc-ringer-pill]", { xPercent: 0 });
          gsap.set("[data-pc-torch-thumb]", { x: 0 });
          gsap.set("[data-pc-torch-glow]", { autoAlpha: 0, scale: 0.7 });
          gsap.set("[data-pc-bright-fill]", { scaleX: 0.45, transformOrigin: "left center" });
          gsap.set("[data-pc-bright-thumb]", { xPercent: 45 });
          gsap.set("[data-pc-ring-wave]", { autoAlpha: 0, scale: 0.75 });

          // Lightweight ambient media equalizer bars (GPU scaleY only)
          const eqTl = gsap.timeline({ repeat: reduceMotion ? 0 : -1, paused: true });
          eqTl
            .to("[data-pc-eq='0']", { scaleY: 1, duration: 0.34, yoyo: true, repeat: 1, ease: "sine.inOut" }, 0)
            .to("[data-pc-eq='1']", { scaleY: 0.35, duration: 0.28, yoyo: true, repeat: 1, ease: "sine.inOut" }, 0.1)
            .to("[data-pc-eq='2']", { scaleY: 0.92, duration: 0.38, yoyo: true, repeat: 1, ease: "sine.inOut" }, 0.18);

          const tl = gsap.timeline({
            repeat: reduceMotion ? 0 : -1,
            paused: true,
            defaults: { ease: "power3.out" },
          });

          // 1. Ringer pill glides Normal -> Vibrate
          tl.to("[data-pc-ringer-pill]", { xPercent: 100, duration: 0.38, ease: "power2.inOut" }, 0.4);

          // 2. Flashlight toggles ON + subtle radial pulse
          tl.to("[data-pc-torch-track]", { backgroundColor: "#F97316", borderColor: "#F97316", duration: 0.2 }, 1.05);
          tl.to("[data-pc-torch-thumb]", { x: 13, duration: 0.2, ease: "power2.out" }, 1.05);
          tl.fromTo(
            "[data-pc-torch-glow]",
            { autoAlpha: 0.8, scale: 0.7 },
            { autoAlpha: 0, scale: 1.55, duration: 0.65, ease: "power2.out", immediateRender: false },
            1.1,
          );

          // 3. Brightness slides smoothly 45% -> 86%
          tl.fromTo(
            brightProxy,
            { v: 45 },
            {
              v: 86,
              duration: 1.15,
              ease: "power2.inOut",
              immediateRender: false,
              onUpdate: () => setBrightness(brightProxy.v),
            },
            1.75,
          );
          tl.fromTo(
            "[data-pc-bright-fill]",
            { scaleX: 0.45 },
            { scaleX: 0.86, duration: 1.15, ease: "power2.inOut", immediateRender: false },
            1.75,
          );
          tl.fromTo(
            "[data-pc-bright-thumb]",
            { xPercent: 45 },
            { xPercent: 86, duration: 1.15, ease: "power2.inOut", immediateRender: false },
            1.75,
          );

          // 4. Ringer moves Vibrate -> Silent, Find My Phone rings with micro-wiggle + pulse wave
          tl.to("[data-pc-ringer-pill]", { xPercent: 200, duration: 0.38, ease: "power2.inOut" }, 3.05);
          tl.to("[data-pc-ring-btn]", { scale: 0.94, duration: 0.1 }, 3.45);
          tl.to("[data-pc-ring-btn]", { scale: 1, duration: 0.16 }, 3.56);
          tl.to(
            "[data-pc-bell-icon]",
            {
              keyframes: [
                { rotation: -16, duration: 0.08 },
                { rotation: 16, duration: 0.08 },
                { rotation: -12, duration: 0.08 },
                { rotation: 10, duration: 0.08 },
                { rotation: 0, duration: 0.1 },
              ],
              ease: "power1.inOut",
            },
            3.52,
          );
          tl.fromTo(
            "[data-pc-ring-wave]",
            { autoAlpha: 0.75, scale: 0.8 },
            { autoAlpha: 0, scale: 1.75, duration: 0.65, ease: "power2.out", immediateRender: false },
            3.52,
          );

          tl.addLabel("peak", 3.7);

          // 5. Smooth reset for seamless loop
          tl.to("[data-pc-torch-track]", { backgroundColor: "#232732", borderColor: "rgba(255,255,255,0.12)", duration: 0.22 }, 4.65);
          tl.to("[data-pc-torch-thumb]", { x: 0, duration: 0.22 }, 4.65);
          tl.to(
            brightProxy,
            {
              v: 45,
              duration: 0.65,
              ease: "power2.inOut",
              onUpdate: () => setBrightness(brightProxy.v),
            },
            4.7,
          );
          tl.to("[data-pc-bright-fill]", { scaleX: 0.45, duration: 0.65, ease: "power2.inOut" }, 4.7);
          tl.to("[data-pc-bright-thumb]", { xPercent: 45, duration: 0.65, ease: "power2.inOut" }, 4.7);
          tl.to("[data-pc-ringer-pill]", { xPercent: 0, duration: 0.42, ease: "power2.inOut" }, 4.85);
          tl.to({}, { duration: 0.35 });

          if (reduceMotion) {
            tl.seek("peak");
            tl.pause();
            eqTl.pause();
          } else {
            const st = ScrollTrigger.create({
              trigger: panel,
              start: "top bottom",
              end: "bottom top",
              onEnter: () => {
                tl.play();
                eqTl.play();
              },
              onEnterBack: () => {
                tl.play();
                eqTl.play();
              },
              onLeave: () => {
                tl.pause();
                eqTl.pause();
              },
              onLeaveBack: () => {
                tl.pause();
                eqTl.pause();
              },
            });
            if (ScrollTrigger.isInViewport(panel)) {
              tl.play();
              eqTl.play();
            }
            return () => {
              st.kill();
              tl.kill();
              eqTl.kill();
            };
          }

          return () => {
            tl.kill();
            eqTl.kill();
          };
        },
        panel,
      );

      return () => mm.revert();
    },
    { scope: panelRef, dependencies: [tab, slideWord] },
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

      {/* Editorial 2-Column Panel (Hairline Rows Left + Live Animated Control Card Right) */}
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

                {/* Live PC Slide Screen Preview receiving taps */}
                <div className="bidir-slide-preview">
                  <div className="bidir-slide-screen" data-bidir-slide-card>
                    <span ref={slideCounterRef} className="mono-data bidir-slide-counter">
                      {`${slideWord} 3 / 18`}
                    </span>
                    <div className="bidir-slide-lines">
                      <span style={{ width: "74%" }} />
                      <span style={{ width: "48%" }} />
                    </div>
                  </div>
                  <div className="bidir-signal-rail">
                    <span className="bidir-signal-pulse" data-bidir-signal />
                  </div>
                  <div className="bidir-progress-track">
                    <span className="bidir-progress-fill" data-bidir-slide-bar />
                  </div>
                </div>

                {/* Paired Android Presentation Clicker */}
                <div className="bidir-slide-controls">
                  <span className="bidir-slide-btn secondary" data-bidir-btn-prev>
                    <ArrowLeft size={14} strokeWidth={2} />
                    <span>{t("phoneToPc.mockPrev")}</span>
                  </span>
                  <span className="bidir-slide-btn primary" data-bidir-btn-next>
                    <span className="bidir-btn-ripple" data-bidir-ring-ripple />
                    <span>{t("phoneToPc.mockNext")}</span>
                    <ArrowRight size={14} strokeWidth={2.2} />
                  </span>
                </div>

                <div className="bidir-mock-divider" />

                {/* Animated Sleep Timer Selector (15m / 30m / 60m) */}
                <div className="bidir-sleep-block">
                  <div className="bidir-sleep-strip">
                    <div className="bidir-sleep-label">
                      <Moon size={13} strokeWidth={1.8} color="#F97316" />
                      <span>{t("phoneToPc.mockSleepTitle")}</span>
                    </div>
                    <div className="bidir-sleep-chips-track mono-data">
                      <span className="bidir-sleep-active-bg" data-bidir-sleep-pill />
                      <span>15m</span>
                      <span>30m</span>
                      <span>60m</span>
                    </div>
                  </div>
                  <div className="bidir-progress-track subtle">
                    <span className="bidir-progress-fill" data-bidir-sleep-bar />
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

                {/* Animated Sliding Sound Profile Bar */}
                <div className="bidir-ringer-mock">
                  <span className="bidir-ringer-active-bg" data-pc-ringer-pill />
                  <span>{t("pcToPhone.mockNormal")}</span>
                  <span>{t("pcToPhone.mockVibrate")}</span>
                  <span>{t("pcToPhone.mockSilent")}</span>
                </div>

                <div className="bidir-mini-rows">
                  {/* Animated Flashlight Switch + Light Pulse */}
                  <div className="bidir-mini-row">
                    <span className="bidir-torch-label">
                      <span className="bidir-icon-pulse-wrap">
                        <span className="bidir-icon-pulse" data-pc-torch-glow />
                        <Flashlight size={13} strokeWidth={1.8} color="#F97316" />
                      </span>
                      {t("pcToPhone.mockTorch")}
                    </span>
                    <span className="stage-mini-switch" data-pc-torch-track>
                      <span className="stage-mini-switch-thumb" data-pc-torch-thumb />
                    </span>
                  </div>

                  {/* Animated Screen Brightness Slider */}
                  <div className="bidir-mini-row bidir-bright-row">
                    <span>
                      <Sun size={13} strokeWidth={1.8} color="#F97316" />
                      {t("pcToPhone.mockBrightness")}
                    </span>
                    <div className="bidir-bright-slider-wrap">
                      <div className="stage-slider-track">
                        <div className="stage-slider-fill" data-pc-bright-fill />
                        <div className="stage-slider-thumb-rail" data-pc-bright-thumb>
                          <span className="stage-slider-thumb" />
                        </div>
                      </div>
                      <span ref={brightnessValRef} className="mono-data bidir-bright-val">
                        45%
                      </span>
                    </div>
                  </div>

                  {/* Animated Find My Phone Ring Action */}
                  <div className="bidir-mini-row">
                    <span>
                      <span className="bidir-icon-pulse-wrap">
                        <span className="bidir-icon-pulse" data-pc-ring-wave />
                        <span className="bidir-bell-wrap" data-pc-bell-icon>
                          <BellRing size={13} strokeWidth={1.8} color="#9CA3AF" />
                        </span>
                      </span>
                      {t("pcToPhone.mockFindPhone")}
                    </span>
                    <span className="bidir-mini-btn" data-pc-ring-btn>
                      {t("pcToPhone.mockRing")}
                    </span>
                  </div>
                </div>

                <div className="bidir-mock-divider" />

                {/* Live Phone Media Strip with Animated Equalizer */}
                <div className="bidir-phone-media-strip">
                  <div className="bidir-phone-media-info">
                    <span className="bidir-eq-badge">
                      <span className="bidir-eq-bar" data-pc-eq="0" style={{ transform: "scaleY(0.45)" }} />
                      <span className="bidir-eq-bar" data-pc-eq="1" style={{ transform: "scaleY(0.85)" }} />
                      <span className="bidir-eq-bar" data-pc-eq="2" style={{ transform: "scaleY(0.55)" }} />
                    </span>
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
