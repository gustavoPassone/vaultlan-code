"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useInViewport,
  usePageVisible,
  useReducedMotionPref,
} from "@/components/motion/useShowcaseLifecycle";
import { AndroidAppMock } from "./AndroidAppMock";
import { DesktopAppMock } from "./DesktopAppMock";
import { LanBridgeBeam, type BridgeDirection } from "./LanBridgeBeam";
import {
  buildShowcaseCopy,
  SHOWCASE_CONSTANTS,
  type ShowcaseActIndex,
} from "./showcase-data";

type ActPhase = 0 | 1 | 2 | 3;

export function HeroProductStage() {
  const t = useTranslations("Stage");
  const copy = useMemo(() => buildShowcaseCopy((key) => t(key)), [t]);

  const outerRef = useRef<HTMLDivElement>(null);
  const manualCopyTimerRef = useRef<number | undefined>(undefined);

  const reducedMotion = useReducedMotionPref();
  const pageVisible = usePageVisible();
  const { inView } = useInViewport(outerRef, { rootMargin: "40px 0px", threshold: 0.08 });

  const [activeAct, setActiveAct] = useState<ShowcaseActIndex>(0);
  const [phase, setPhase] = useState<ActPhase>(0);
  const [userPaused, setUserPaused] = useState(false);
  const [manualCopied, setManualCopied] = useState(false);
  const [signalState, setSignalState] = useState<{ dir: BridgeDirection; key: number }>({
    dir: "idle",
    key: 0,
  });

  // Auto-pause cleanly when off-screen, tab hidden, user-paused, or reduced-motion is set
  const isPaused = userPaused || reducedMotion;
  const shouldTick = !isPaused && inView && pageVisible;

  // Lightweight CSS-driven 4-step sequencer (zero continuous rAF loops)
  useEffect(() => {
    if (!shouldTick) return;

    const timers: number[] = [];
    const schedule = (ms: number, fn: () => void) => {
      timers.push(window.setTimeout(fn, ms));
    };

    const pulse = (dir: BridgeDirection) => {
      setSignalState((prev) => ({ dir, key: prev.key + 1 }));
    };

    // Start from phase 0 cleanly when entering or resuming an act
    schedule(0, () => {
      setPhase(0);
      setSignalState((prev) => ({ dir: "idle", key: prev.key }));
    });

    if (activeAct === 0) {
      // Act 1: Expand WhatsApp chat + SMS arrives -> subtle LAN pulse -> TwoFaStrip appears -> Copy confirmed
      schedule(750, () => setPhase(1));
      schedule(1450, () => pulse("rtl"));
      schedule(1850, () => setPhase(2));
      schedule(3550, () => setPhase(3));
    } else if (activeAct === 1) {
      // Act 2: File lands in dropzone -> transfer starts with LAN pulse -> completes cleanly at 100%
      schedule(650, () => setPhase(1));
      schedule(1250, () => {
        setPhase(2);
        pulse("ltr");
      });
      schedule(3450, () => setPhase(3));
    } else if (activeAct === 2) {
      // Act 3: Phone advances Slide & volume -> PC toggles Phone Sound Profile & Flashlight
      schedule(850, () => {
        setPhase(1);
        pulse("rtl");
      });
      schedule(1350, () => setPhase(2));
      schedule(3450, () => {
        pulse("ltr");
        setPhase(3);
      });
    } else {
      // Act 4: Phone scanner single hairline sweep -> LAN pulse -> Desktop ready for Ctrl+V
      schedule(650, () => setPhase(1));
      schedule(1850, () => {
        setPhase(2);
        pulse("rtl");
      });
      schedule(2450, () => setPhase(3));
    }

    schedule(SHOWCASE_CONSTANTS.actDurationMs, () => {
      setActiveAct((cur) => ((cur + 1) % 4) as ShowcaseActIndex);
      setPhase(0);
      setSignalState((prev) => ({ dir: "idle", key: prev.key }));
    });

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [activeAct, shouldTick]);

  const handleSelectAct = useCallback(
    (index: ShowcaseActIndex) => {
      setActiveAct(index);
      setManualCopied(false);
      setSignalState((prev) => ({ dir: "idle", key: prev.key }));
      setPhase(isPaused ? 3 : 0);
    },
    [isPaused],
  );

  const handleTogglePause = useCallback(() => {
    setUserPaused((cur) => {
      const nextPaused = !cur;
      if (nextPaused) {
        setPhase((p) => (p === 0 ? 3 : p));
        setSignalState((prev) => ({ dir: "idle", key: prev.key }));
      }
      return nextPaused;
    });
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

  useEffect(() => {
    return () => {
      if (manualCopyTimerRef.current !== undefined) {
        window.clearTimeout(manualCopyTimerRef.current);
      }
    };
  }, []);

  // Derive clean, deterministic UI props from (activeAct, effectivePhase)
  const effectivePhase: ActPhase = reducedMotion ? 3 : phase;
  const effectiveSignal: { dir: BridgeDirection; key: number } = reducedMotion
    ? { dir: "idle", key: 0 }
    : signalState;

  const isChatExpanded = activeAct === 0 && effectivePhase >= 1;
  const showSmsBanner = activeAct === 0 && effectivePhase >= 1;
  const showTwoFa = activeAct === 0 && effectivePhase >= 2;
  const isCopied = manualCopied || (activeAct === 0 && effectivePhase >= 3);

  const transferStage: "idle" | "dropping" | "active" | "done" =
    activeAct !== 1
      ? "idle"
      : effectivePhase === 0
        ? "idle"
        : effectivePhase === 1
          ? "dropping"
          : effectivePhase === 2
            ? "active"
            : "done";
  const transferPct =
    activeAct !== 1 ? 0 : effectivePhase <= 1 ? 0 : effectivePhase === 2 ? 72 : 100;

  const slidePressed = activeAct === 2 && effectivePhase === 1;
  const slideAdvanced = activeAct === 2 && effectivePhase >= 2;
  const isPlaying = activeAct === 2 && effectivePhase >= 2;
  const volumePct =
    activeAct === 2 && effectivePhase >= 2
      ? SHOWCASE_CONSTANTS.volumeEnd
      : SHOWCASE_CONSTANTS.volumeStart;
  const ringerMode: "normal" | "vibrate" | "silent" =
    activeAct === 2 && effectivePhase >= 3 ? "vibrate" : "normal";
  const isFlashlightOn = activeAct === 2 && effectivePhase >= 3;

  const scanSweeping = activeAct === 3 && effectivePhase === 1;
  const scanSent = activeAct === 3 && effectivePhase >= 2;
  const scanReady = activeAct === 3 && effectivePhase >= 3;

  return (
    <div ref={outerRef} className="hero-stage-outer">
      <div
        className="hero-stage-shell"
        role="region"
        aria-label={copy.ariaLabel}
      >
        {/* Top Act Navigation Bar — clean, dynamic Light/Dark colors */}
        <div className="stage-controls-bar">
          <div className="stage-act-tabs" role="tablist" aria-label={copy.ariaLabel}>
            {copy.acts.map((label, idx) => {
              const actIdx = idx as ShowcaseActIndex;
              const isActive = activeAct === actIdx;
              const isCompleted = activeAct > actIdx;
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
                  <span className="stage-act-track" aria-hidden="true">
                    <span
                      key={isActive ? `fill-${activeAct}-${shouldTick}` : `idle-${actIdx}`}
                      className="stage-act-fill"
                      data-state={
                        isActive
                          ? shouldTick
                            ? "running"
                            : "paused-active"
                          : isCompleted
                            ? "done"
                            : "idle"
                      }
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
              <Play size={13} strokeWidth={2} aria-hidden="true" />
            ) : (
              <Pause size={13} strokeWidth={2} aria-hidden="true" />
            )}
            <span>{isPaused ? copy.play : copy.pause}</span>
          </button>
        </div>

        {/* Dual-App Synchronized Arena: Desktop (Left) <-> LAN Bridge <-> Android (Right) */}
        <div className="stage-arena">
          <DesktopAppMock
            copy={copy}
            activeAct={activeAct}
            showTwoFa={showTwoFa}
            isCopied={isCopied}
            isChatExpanded={isChatExpanded}
            transferStage={transferStage}
            transferPct={transferPct}
            ringerMode={ringerMode}
            isFlashlightOn={isFlashlightOn}
            slideAdvanced={slideAdvanced}
            volumePct={volumePct}
            scanReady={scanReady}
            onCopyClick={handleManualCopy}
          />
          <LanBridgeBeam
            badgeLabel={copy.bridgeBadge}
            activeAct={activeAct}
            signalDir={effectiveSignal.dir}
            signalKey={effectiveSignal.key}
          />
          <AndroidAppMock
            copy={copy}
            activeAct={activeAct}
            showSmsBanner={showSmsBanner}
            transferStage={transferStage}
            transferPct={transferPct}
            isPlaying={isPlaying}
            slidePressed={slidePressed}
            isFlashlightOn={isFlashlightOn}
            volumePct={volumePct}
            scanSweeping={scanSweeping}
            scanSent={scanSent}
          />
        </div>
      </div>
    </div>
  );
}
