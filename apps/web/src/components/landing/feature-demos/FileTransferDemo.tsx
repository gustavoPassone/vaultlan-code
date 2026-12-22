"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, Check, FileArchive, Monitor, RefreshCw, Smartphone, Wifi } from "lucide-react";
import { useTranslations } from "next-intl";
import { useInViewport, useReducedMotionPref } from "@/components/motion/useShowcaseLifecycle";

type TransferPhase = "transferring" | "resuming" | "done";

/**
 * Mirrors Desktop's real TransferItemRow inside an InsetGroup (PhaseThree.tsx).
 * Runs one calm, smooth transfer demonstration on viewport entry and settles cleanly.
 */
export function FileTransferDemo() {
  const t = useTranslations("Home.daily.files");
  const rootRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotionPref();
  const { hasEntered } = useInViewport(rootRef, { threshold: 0.18 });

  const [phase, setPhase] = useState<TransferPhase>("transferring");
  const [pct, setPct] = useState<number>(38);
  const [speed, setSpeed] = useState<number>(86);

  useEffect(() => {
    if (reducedMotion || !hasEntered) return;

    const timers = [
      window.setTimeout(() => {
        setPhase("transferring");
        setPct(58);
        setSpeed(92);
      }, 250),
      window.setTimeout(() => {
        setPhase("resuming");
        setPct(58);
        setSpeed(0);
      }, 1450),
      window.setTimeout(() => {
        setPhase("transferring");
        setPct(88);
        setSpeed(88);
      }, 2250),
      window.setTimeout(() => {
        setPhase("done");
        setPct(100);
        setSpeed(88);
      }, 3100),
    ];

    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [hasEntered, reducedMotion]);

  const effectivePhase: TransferPhase = reducedMotion ? "done" : phase;
  const effectivePct = reducedMotion ? 100 : pct;
  const effectiveSpeed = reducedMotion ? 88 : speed;

  const statusText =
    effectivePhase === "done"
      ? t("mockCompleted")
      : effectivePhase === "resuming"
        ? t("mockResuming")
        : t("mockTransferring");

  const gb = ((effectivePct / 100) * 1.4).toFixed(2);
  const speedText = effectiveSpeed > 0 ? `${effectiveSpeed} MB/s` : "-- MB/s";

  return (
    <div ref={rootRef} className="feature-visual-frame demo-ft-frame">
      {/* Quiet LAN Route Header (no continuous flying packets) */}
      <div className="demo-ft-route" aria-hidden="true">
        <span className="demo-ft-endpoint">
          <Smartphone size={14} strokeWidth={1.75} className="stage-icon-accent" />
          <span>{t("mockFrom")}</span>
        </span>
        <span className="demo-ft-track">
          <span className="demo-ft-rail" />
          <span className="demo-ft-wifi-hub">
            <Wifi size={12} strokeWidth={1.8} />
          </span>
        </span>
        <span className="demo-ft-endpoint">
          <Monitor size={14} strokeWidth={1.75} className="stage-icon-accent" />
          <span>{t("mockTo")}</span>
        </span>
      </div>

      {/* Real Desktop InsetGroup: Active TransferItemRow + Queued Row separated by 1px hairline */}
      <div className="demo-ft-group">
        <div className="demo-ft-group-row">
          <div className="demo-ft-file">
            <div className="demo-ft-file-left">
              <span className={`demo-ft-icon ${effectivePhase === "done" ? "done" : ""}`} aria-hidden="true">
                {effectivePhase === "done" ? (
                  <Check size={14} strokeWidth={2.3} />
                ) : (
                  <ArrowDownToLine size={14} strokeWidth={1.85} />
                )}
              </span>
              <div className="demo-ft-file-copy">
                <div className="demo-ft-name">{t("mockFile")}</div>
                <div className="mono-data demo-ft-metrics">
                  <span>{`${gb} GB / 1.40 GB`}</span>
                  <span>·</span>
                  <span>{speedText}</span>
                </div>
              </div>
            </div>
            <span className={`mono-data demo-ft-pct ${effectivePhase === "done" ? "done" : ""}`}>
              {`${effectivePct}%`}
            </span>
          </div>

          <div className="demo-ft-bar-track" aria-hidden="true">
            <div
              className={`demo-ft-bar-fill ${effectivePhase === "done" ? "done" : ""}`}
              style={{ transform: `scaleX(${effectivePct / 100})` }}
            />
          </div>

          <div className="demo-ft-status-line">
            <span className={`demo-ft-status-label ${effectivePhase}`}>
              {effectivePhase === "done" ? (
                <Check size={13} strokeWidth={2.2} aria-hidden="true" />
              ) : (
                <RefreshCw size={12} strokeWidth={1.8} aria-hidden="true" />
              )}
              <span>{statusText}</span>
            </span>
          </div>
        </div>

        <div className="demo-ft-queue-row">
          <span className="demo-ft-queue-file">
            <FileArchive size={13} strokeWidth={1.75} aria-hidden="true" />
            <span>{t("mockNextFile")}</span>
          </span>
          <span className="mono-data demo-ft-queue-tag">{t("mockQueued")}</span>
        </div>
      </div>

      {/* Footer Guarantees */}
      <div className="demo-ft-footer">
        <span className="demo-ft-guarantee">
          <Check size={14} strokeWidth={2} className="stage-icon-connected" aria-hidden="true" />
          {t("mockOriginal")}
        </span>
        <span className={`demo-ft-guarantee ${effectivePhase === "resuming" ? "highlight" : ""}`}>
          <RefreshCw size={13} strokeWidth={1.75} className="stage-icon-accent" aria-hidden="true" />
          {t("mockResume")}
        </span>
      </div>
    </div>
  );
}
