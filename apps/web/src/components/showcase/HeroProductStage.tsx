"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { AndroidAppMock } from "./AndroidAppMock";
import { DesktopAppMock } from "./DesktopAppMock";
import { LanBridgeBeam } from "./LanBridgeBeam";
import {
  buildShowcaseCopy,
  SHOWCASE_CONSTANTS,
  type ShowcaseActIndex,
} from "./showcase-data";

gsap.registerPlugin(ScrollTrigger, useGSAP);

export function HeroProductStage() {
  const t = useTranslations("Stage");
  const copy = useMemo(() => buildShowcaseCopy((key) => t(key)), [t]);

  const outerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const masterTlRef = useRef<gsap.core.Timeline | null>(null);
  const reducedMotionRef = useRef(false);
  const userPausedRef = useRef(false);
  const manualCopyTimerRef = useRef<number | undefined>(undefined);

  // Direct DOM refs for 60fps tabular numeric counters (zero React re-renders per frame)
  const desktopPctRef = useRef<HTMLSpanElement>(null);
  const androidPctRef = useRef<HTMLSpanElement>(null);
  const desktopVolRef = useRef<HTMLSpanElement>(null);
  const androidVolRef = useRef<HTMLSpanElement>(null);

  const [activeAct, setActiveAct] = useState<ShowcaseActIndex>(0);
  const [autoCopied, setAutoCopied] = useState(false);
  const [manualCopied, setManualCopied] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    return () => {
      if (manualCopyTimerRef.current !== undefined) {
        window.clearTimeout(manualCopyTimerRef.current);
      }
    };
  }, []);

  const handleManualCopy = useCallback(() => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(SHOWCASE_CONSTANTS.twoFaCodeRaw).catch(() => {});
    }
    setManualCopied(true);
    if (manualCopyTimerRef.current !== undefined) {
      window.clearTimeout(manualCopyTimerRef.current);
    }
    manualCopyTimerRef.current = window.setTimeout(() => {
      setManualCopied(false);
    }, 2000);
  }, []);

  useGSAP(
    () => {
      const root = stageRef.current;
      const outer = outerRef.current;
      if (!root || !outer) return;

      const setTransferPct = (value: number) => {
        const text = `${Math.round(value)}%`;
        if (desktopPctRef.current) desktopPctRef.current.textContent = text;
        if (androidPctRef.current) androidPctRef.current.textContent = text;
      };

      const setVolumePct = (value: number) => {
        const text = `${Math.round(value)}%`;
        if (desktopVolRef.current) desktopVolRef.current.textContent = text;
        if (androidVolRef.current) androidVolRef.current.textContent = text;
      };

      const mm = gsap.matchMedia();

      mm.add(
        {
          all: "(min-width: 0px)",
          isDesktop: "(min-width: 1024px)",
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const { isDesktop, reduceMotion } = context.conditions ?? {
            isDesktop: false,
            reduceMotion: false,
          };
          reducedMotionRef.current = Boolean(reduceMotion);

          // Initial calm hidden states (GPU transform + autoAlpha only)
          gsap.set("[data-android-sms]", { autoAlpha: 0, y: -20 });
          gsap.set("[data-desktop-toast-2fa]", { autoAlpha: 0, y: 16, scale: 0.96 });
          gsap.set("[data-desktop-dropzone-ring]", { autoAlpha: 0 });
          gsap.set("[data-desktop-file-chip]", { autoAlpha: 0, y: -14, scale: 0.94 });
          gsap.set("[data-desktop-transfer-row]", { autoAlpha: 0, y: 8 });
          gsap.set("[data-android-transfer]", { autoAlpha: 0, y: 14, scale: 0.96 });
          gsap.set("[data-android-saved]", { autoAlpha: 0, y: 6 });
          gsap.set("[data-desktop-volume-hud]", { autoAlpha: 0, y: -14, scale: 0.96 });
          gsap.set("[data-android-share]", { autoAlpha: 0, y: 36 });
          gsap.set("[data-desktop-link-toast]", { autoAlpha: 0, y: 16, scale: 0.96 });
          gsap.set(
            "[data-beam-pulse-rtl], [data-beam-pulse-ltr], [data-beam-pulse-v-up], [data-beam-pulse-v-down]",
            { autoAlpha: 0 },
          );
          gsap.set("[data-act-progress]", { scaleX: 0, transformOrigin: "left center" });
          gsap.set("[data-desktop-progress], [data-android-progress]", {
            scaleX: 0,
            transformOrigin: "left center",
          });
          gsap.set("[data-android-vol-fill], [data-desktop-vol-fill]", {
            scaleX: SHOWCASE_CONSTANTS.volumeStart / 100,
            transformOrigin: "left center",
          });
          gsap.set("[data-android-vol-thumb]", {
            xPercent: SHOWCASE_CONSTANTS.volumeStart,
          });
          setTransferPct(0);
          setVolumePct(SHOWCASE_CONSTANTS.volumeStart);

          const transferProxy = { p: 0 };
          const volumeProxy = { v: SHOWCASE_CONSTANTS.volumeStart };
          const d = SHOWCASE_CONSTANTS.actDurationSeconds;

          // 4-Act Master Timeline (~18s seamless loop)
          const master = gsap.timeline({
            repeat: reduceMotion ? 0 : -1,
            paused: Boolean(reduceMotion) || userPausedRef.current,
            defaults: { ease: "power3.out" },
          });

          // ----------------------------------------------------------
          // ACT 1: 2FA Code without touching phone (Phone -> PC)
          // ----------------------------------------------------------
          master.addLabel("act0", 0);
          master.call(
            () => {
              setActiveAct(0);
              setAutoCopied(false);
              setIsPlaying(false);
            },
            undefined,
            "act0",
          );
          master.set("[data-act-progress]", { scaleX: 0 }, "act0");
          master.fromTo(
            "[data-act-progress='0']",
            { scaleX: 0 },
            { scaleX: 1, duration: d, ease: "none" },
            "act0",
          );
          master.to(
            "[data-android-sms]",
            { autoAlpha: 1, y: 0, duration: 0.36, force3D: true },
            "act0+=0.15",
          );
          master.fromTo(
            "[data-beam-pulse-rtl]",
            { autoAlpha: 0, xPercent: 180 },
            {
              autoAlpha: 1,
              xPercent: -180,
              duration: 0.65,
              ease: "power2.inOut",
              immediateRender: false,
            },
            "act0+=0.62",
          );
          master.set("[data-beam-pulse-rtl]", { autoAlpha: 0 }, "act0+=1.28");
          master.fromTo(
            "[data-beam-pulse-v-up]",
            { autoAlpha: 0, yPercent: 140 },
            {
              autoAlpha: 1,
              yPercent: -140,
              duration: 0.65,
              ease: "power2.inOut",
              immediateRender: false,
            },
            "act0+=0.62",
          );
          master.set("[data-beam-pulse-v-up]", { autoAlpha: 0 }, "act0+=1.28");
          master.to(
            "[data-desktop-toast-2fa]",
            { autoAlpha: 1, y: 0, scale: 1, duration: 0.38, force3D: true },
            "act0+=1.02",
          );
          master.to(
            "[data-desktop-copy-btn]",
            { scale: 0.95, duration: 0.1, ease: "power2.out" },
            "act0+=2.0",
          );
          master.call(() => setAutoCopied(true), undefined, "act0+=2.08");
          master.to(
            "[data-desktop-copy-btn]",
            { scale: 1, duration: 0.18, ease: "power3.out" },
            "act0+=2.1",
          );
          master.addLabel("act0Peak", "act0+=2.32");
          master.to(
            "[data-android-sms]",
            { autoAlpha: 0, y: -16, duration: 0.32, ease: "power2.in" },
            "act0+=3.95",
          );
          master.to(
            "[data-desktop-toast-2fa]",
            { autoAlpha: 0, y: 12, scale: 0.97, duration: 0.32, ease: "power2.in" },
            "act0+=3.95",
          );

          // ----------------------------------------------------------
          // ACT 2: Large File Transfer (PC -> Phone)
          // ----------------------------------------------------------
          const a1 = d;
          master.addLabel("act1", a1);
          master.call(
            () => {
              setActiveAct(1);
              setAutoCopied(false);
              setIsPlaying(false);
              transferProxy.p = 0;
              setTransferPct(0);
            },
            undefined,
            "act1",
          );
          master.set("[data-act-progress]", { scaleX: 0 }, "act1");
          master.set("[data-act-progress='0']", { scaleX: 1 }, "act1");
          master.set(
            "[data-desktop-progress], [data-android-progress]",
            { scaleX: 0 },
            "act1",
          );
          master.set("[data-android-saved]", { autoAlpha: 0, y: 6 }, "act1");
          master.fromTo(
            "[data-act-progress='1']",
            { scaleX: 0 },
            { scaleX: 1, duration: d, ease: "none" },
            "act1",
          );
          master.to(
            "[data-desktop-file-chip]",
            { autoAlpha: 1, y: 0, scale: 1, duration: 0.36, force3D: true },
            "act1+=0.14",
          );
          master.to(
            "[data-desktop-dropzone]",
            {
              scale: 1.012,
              duration: 0.24,
              force3D: true,
            },
            "act1+=0.26",
          );
          master.to(
            "[data-desktop-dropzone-ring]",
            { autoAlpha: 1, duration: 0.24 },
            "act1+=0.26",
          );
          master.to(
            "[data-desktop-dropzone]",
            { scale: 1, duration: 0.24 },
            "act1+=0.52",
          );
          master.to(
            "[data-desktop-transfer-row]",
            { autoAlpha: 1, y: 0, duration: 0.28 },
            "act1+=0.52",
          );
          master.to(
            "[data-android-transfer]",
            { autoAlpha: 1, y: 0, scale: 1, duration: 0.34, force3D: true },
            "act1+=0.58",
          );
          master.fromTo(
            "[data-beam-pulse-ltr]",
            { autoAlpha: 0, xPercent: -180 },
            {
              autoAlpha: 1,
              xPercent: 180,
              duration: 0.62,
              repeat: 1,
              repeatDelay: 0.32,
              ease: "power2.inOut",
              immediateRender: false,
            },
            "act1+=0.65",
          );
          master.set("[data-beam-pulse-ltr]", { autoAlpha: 0 }, "act1+=2.25");
          master.fromTo(
            "[data-beam-pulse-v-down]",
            { autoAlpha: 0, yPercent: -140 },
            {
              autoAlpha: 1,
              yPercent: 140,
              duration: 0.62,
              repeat: 1,
              repeatDelay: 0.32,
              ease: "power2.inOut",
              immediateRender: false,
            },
            "act1+=0.65",
          );
          master.set("[data-beam-pulse-v-down]", { autoAlpha: 0 }, "act1+=2.25");
          master.fromTo(
            transferProxy,
            { p: 0 },
            {
              p: 100,
              duration: 1.85,
              ease: "power2.inOut",
              immediateRender: false,
              onUpdate: () => setTransferPct(transferProxy.p),
            },
            "act1+=0.72",
          );
          master.fromTo(
            "[data-desktop-progress], [data-android-progress]",
            { scaleX: 0 },
            { scaleX: 1, duration: 1.85, ease: "power2.inOut", immediateRender: false },
            "act1+=0.72",
          );
          master.to(
            "[data-android-saved]",
            { autoAlpha: 1, y: 0, duration: 0.28 },
            "act1+=2.62",
          );
          master.addLabel("act1Peak", "act1+=2.95");
          master.to(
            "[data-desktop-file-chip], [data-desktop-transfer-row]",
            { autoAlpha: 0, y: -6, duration: 0.3, ease: "power2.in" },
            "act1+=3.95",
          );
          master.to(
            "[data-desktop-dropzone-ring]",
            { autoAlpha: 0, duration: 0.3 },
            "act1+=3.95",
          );
          master.to(
            "[data-android-transfer]",
            { autoAlpha: 0, y: 12, scale: 0.97, duration: 0.32, ease: "power2.in" },
            "act1+=3.95",
          );

          // ----------------------------------------------------------
          // ACT 3: PC Media & Real Volume Control (Phone -> PC)
          // ----------------------------------------------------------
          const a2 = d * 2;
          master.addLabel("act2", a2);
          master.call(
            () => {
              setActiveAct(2);
              setAutoCopied(false);
              setIsPlaying(false);
              volumeProxy.v = SHOWCASE_CONSTANTS.volumeStart;
              setVolumePct(SHOWCASE_CONSTANTS.volumeStart);
            },
            undefined,
            "act2",
          );
          master.set("[data-act-progress]", { scaleX: 0 }, "act2");
          master.set("[data-act-progress='0'], [data-act-progress='1']", { scaleX: 1 }, "act2");
          master.set(
            "[data-android-vol-fill], [data-desktop-vol-fill]",
            { scaleX: SHOWCASE_CONSTANTS.volumeStart / 100 },
            "act2",
          );
          master.set(
            "[data-android-vol-thumb]",
            { xPercent: SHOWCASE_CONSTANTS.volumeStart },
            "act2",
          );
          master.fromTo(
            "[data-act-progress='2']",
            { scaleX: 0 },
            { scaleX: 1, duration: d, ease: "none" },
            "act2",
          );
          master.to(
            "[data-android-play-btn]",
            { scale: 0.91, duration: 0.12, ease: "power2.out" },
            "act2+=0.2",
          );
          master.call(() => setIsPlaying(true), undefined, "act2+=0.3");
          master.to(
            "[data-android-play-btn]",
            { scale: 1.06, duration: 0.14, ease: "power2.out" },
            "act2+=0.32",
          );
          master.to(
            "[data-android-play-btn]",
            { scale: 1, duration: 0.16 },
            "act2+=0.46",
          );
          master.to(
            "[data-desktop-volume-hud]",
            { autoAlpha: 1, y: 0, scale: 1, duration: 0.34, force3D: true },
            "act2+=0.55",
          );
          master.fromTo(
            "[data-beam-pulse-rtl]",
            { autoAlpha: 0, xPercent: 180 },
            {
              autoAlpha: 1,
              xPercent: -180,
              duration: 0.65,
              ease: "power2.inOut",
              immediateRender: false,
            },
            "act2+=0.7",
          );
          master.set("[data-beam-pulse-rtl]", { autoAlpha: 0 }, "act2+=1.36");
          master.fromTo(
            "[data-beam-pulse-v-up]",
            { autoAlpha: 0, yPercent: 140 },
            {
              autoAlpha: 1,
              yPercent: -140,
              duration: 0.65,
              ease: "power2.inOut",
              immediateRender: false,
            },
            "act2+=0.7",
          );
          master.set("[data-beam-pulse-v-up]", { autoAlpha: 0 }, "act2+=1.36");
          master.fromTo(
            volumeProxy,
            { v: SHOWCASE_CONSTANTS.volumeStart },
            {
              v: SHOWCASE_CONSTANTS.volumeEnd,
              duration: 1.5,
              ease: "power2.inOut",
              immediateRender: false,
              onUpdate: () => setVolumePct(volumeProxy.v),
            },
            "act2+=0.85",
          );
          master.fromTo(
            "[data-android-vol-fill], [data-desktop-vol-fill]",
            { scaleX: SHOWCASE_CONSTANTS.volumeStart / 100 },
            {
              scaleX: SHOWCASE_CONSTANTS.volumeEnd / 100,
              duration: 1.5,
              ease: "power2.inOut",
              immediateRender: false,
            },
            "act2+=0.85",
          );
          master.fromTo(
            "[data-android-vol-thumb]",
            { xPercent: SHOWCASE_CONSTANTS.volumeStart },
            {
              xPercent: SHOWCASE_CONSTANTS.volumeEnd,
              duration: 1.5,
              ease: "power2.inOut",
              immediateRender: false,
            },
            "act2+=0.85",
          );
          master.addLabel("act2Peak", "act2+=2.55");
          master.to(
            "[data-desktop-volume-hud]",
            { autoAlpha: 0, y: -12, scale: 0.97, duration: 0.32, ease: "power2.in" },
            "act2+=3.95",
          );

          // ----------------------------------------------------------
          // ACT 4: 1-Tap Shared Link (Phone -> PC)
          // ----------------------------------------------------------
          const a3 = d * 3;
          master.addLabel("act3", a3);
          master.call(
            () => {
              setActiveAct(3);
              setAutoCopied(false);
            },
            undefined,
            "act3",
          );
          master.set("[data-act-progress]", { scaleX: 0 }, "act3");
          master.set(
            "[data-act-progress='0'], [data-act-progress='1'], [data-act-progress='2']",
            { scaleX: 1 },
            "act3",
          );
          master.fromTo(
            "[data-act-progress='3']",
            { scaleX: 0 },
            { scaleX: 1, duration: d, ease: "none" },
            "act3",
          );
          master.to(
            "[data-android-share]",
            { autoAlpha: 1, y: 0, duration: 0.36, force3D: true },
            "act3+=0.2",
          );
          master.to(
            "[data-android-share-btn]",
            { scale: 0.95, duration: 0.11, ease: "power2.out" },
            "act3+=0.82",
          );
          master.to(
            "[data-android-share-btn]",
            { scale: 1, duration: 0.16 },
            "act3+=0.94",
          );
          master.fromTo(
            "[data-beam-pulse-rtl]",
            { autoAlpha: 0, xPercent: 180 },
            {
              autoAlpha: 1,
              xPercent: -180,
              duration: 0.65,
              ease: "power2.inOut",
              immediateRender: false,
            },
            "act3+=1.0",
          );
          master.set("[data-beam-pulse-rtl]", { autoAlpha: 0 }, "act3+=1.66");
          master.fromTo(
            "[data-beam-pulse-v-up]",
            { autoAlpha: 0, yPercent: 140 },
            {
              autoAlpha: 1,
              yPercent: -140,
              duration: 0.65,
              ease: "power2.inOut",
              immediateRender: false,
            },
            "act3+=1.0",
          );
          master.set("[data-beam-pulse-v-up]", { autoAlpha: 0 }, "act3+=1.66");
          master.to(
            "[data-desktop-link-toast]",
            { autoAlpha: 1, y: 0, scale: 1, duration: 0.38, force3D: true },
            "act3+=1.38",
          );
          master.addLabel("act3Peak", "act3+=2.2");
          master.to(
            "[data-android-share]",
            { autoAlpha: 0, y: 32, duration: 0.32, ease: "power2.in" },
            "act3+=3.95",
          );
          master.to(
            "[data-desktop-link-toast]",
            { autoAlpha: 0, y: 12, scale: 0.97, duration: 0.32, ease: "power2.in" },
            "act3+=3.95",
          );

          masterTlRef.current = master;

          if (reduceMotion) {
            master.seek("act0Peak");
            setAutoCopied(true);
            setIsPaused(true);
          } else {
            // Smart off-viewport auto-pause (saves CPU & battery)
            ScrollTrigger.create({
              trigger: outer,
              start: "top bottom",
              end: "bottom top",
              onLeave: () => master.pause(),
              onLeaveBack: () => master.pause(),
              onEnter: () => {
                if (!userPausedRef.current) master.play();
              },
              onEnterBack: () => {
                if (!userPausedRef.current) master.play();
              },
            });

            // Subtle initial opacity entrance on outer wrapper (keeps trigger geometry & child parallax transforms conflict-free)
            gsap.from(outer, {
              opacity: 0,
              duration: 0.65,
              delay: 0.08,
              ease: "power3.out",
              clearProps: "opacity",
            });

            // Desktop-only layered scroll parallax (GPU transforms only)
            if (isDesktop) {
              const parallaxTl = gsap.timeline({
                scrollTrigger: {
                  trigger: outer,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: 0.6,
                  invalidateOnRefresh: true,
                },
              });

              parallaxTl
                .fromTo(
                  "[data-parallax-stage]",
                  { y: 14 },
                  { y: -16, ease: "none", force3D: true },
                  0,
                )
                .fromTo(
                  "[data-parallax-desktop]",
                  { y: 6 },
                  { y: -10, ease: "none", force3D: true },
                  0,
                )
                .fromTo(
                  "[data-parallax-android]",
                  { y: 20 },
                  { y: -22, ease: "none", force3D: true },
                  0,
                );
            }
          }

          return () => {
            master.kill();
            masterTlRef.current = null;
          };
        },
        outer,
      );

      return () => mm.revert();
    },
    { scope: outerRef },
  );

  const handleSelectAct = useCallback((index: ShowcaseActIndex) => {
    const tl = masterTlRef.current;
    setActiveAct(index);
    setManualCopied(false);
    if (!tl) return;

    if (reducedMotionRef.current || userPausedRef.current) {
      setAutoCopied(index === 0);
      setIsPlaying(index === 2);
      tl.seek(`act${index}Peak`);
      tl.pause();
      const pctText = index === 1 ? "100%" : "0%";
      if (desktopPctRef.current) desktopPctRef.current.textContent = pctText;
      if (androidPctRef.current) androidPctRef.current.textContent = pctText;
      const volText = `${index === 2 ? SHOWCASE_CONSTANTS.volumeEnd : SHOWCASE_CONSTANTS.volumeStart}%`;
      if (desktopVolRef.current) desktopVolRef.current.textContent = volText;
      if (androidVolRef.current) androidVolRef.current.textContent = volText;
    } else {
      setAutoCopied(false);
      setIsPlaying(false);
      tl.seek(`act${index}`);
      if (desktopPctRef.current) desktopPctRef.current.textContent = "0%";
      if (androidPctRef.current) androidPctRef.current.textContent = "0%";
      const startVol = `${SHOWCASE_CONSTANTS.volumeStart}%`;
      if (desktopVolRef.current) desktopVolRef.current.textContent = startVol;
      if (androidVolRef.current) androidVolRef.current.textContent = startVol;
      tl.play();
    }
  }, []);

  const handleTogglePause = useCallback(() => {
    const tl = masterTlRef.current;
    if (!tl) return;

    if (userPausedRef.current || tl.paused()) {
      userPausedRef.current = false;
      setIsPaused(false);
      if (reducedMotionRef.current) {
        reducedMotionRef.current = false;
      }
      tl.play();
    } else {
      userPausedRef.current = true;
      setIsPaused(true);
      tl.pause();
    }
  }, []);

  return (
    <div ref={outerRef} className="hero-stage-outer">
      <div
        ref={stageRef}
        className="hero-stage-shell"
        data-parallax-stage
        role="region"
        aria-label={copy.ariaLabel}
      >
        {/* Top Act Navigation Bar with Synced Vault Orange Progress */}
        <div className="stage-controls-bar">
          <div className="stage-act-tabs" role="tablist" aria-label={copy.ariaLabel}>
            {copy.acts.map((label, idx) => {
              const actIdx = idx as ShowcaseActIndex;
              const isActive = activeAct === actIdx;
              return (
                <button
                  key={label}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={isActive ? "stage-act-btn active" : "stage-act-btn"}
                  onClick={() => handleSelectAct(actIdx)}
                >
                  <span className="mono-data">{label}</span>
                  <span className="stage-act-track" aria-hidden>
                    <span
                      className="stage-act-fill"
                      data-act-progress={actIdx}
                    />
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className="stage-pause-btn"
            aria-pressed={isPaused}
            onClick={handleTogglePause}
          >
            {isPaused ? (
              <Play size={13} strokeWidth={2} aria-hidden />
            ) : (
              <Pause size={13} strokeWidth={2} aria-hidden />
            )}
            <span>{isPaused ? copy.play : copy.pause}</span>
          </button>
        </div>

        {/* Dual-App Synchronized Arena: Desktop (Left) <-> LAN Beam <-> Android (Right) */}
        <div className="stage-arena">
          <DesktopAppMock
            copy={copy}
            activeAct={activeAct}
            isCopied={autoCopied || manualCopied}
            isPlaying={isPlaying}
            onCopyClick={handleManualCopy}
            desktopPctRef={desktopPctRef}
            desktopVolRef={desktopVolRef}
          />
          <LanBridgeBeam badgeLabel={copy.bridgeBadge} activeAct={activeAct} />
          <AndroidAppMock
            copy={copy}
            isPlaying={isPlaying}
            androidPctRef={androidPctRef}
            androidVolRef={androidVolRef}
          />
        </div>
      </div>
    </div>
  );
}
