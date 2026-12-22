"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Monitor, ShieldCheck, Smartphone, Wifi } from "lucide-react";
import { useTranslations } from "next-intl";
import { useInViewport, useReducedMotionPref } from "@/components/motion/useShowcaseLifecycle";

export type TimelineStep = {
  number: string;
  title: string;
  description: string;
};

type StepStage = "idle" | "active" | "done";

export function HowItWorksTimeline({ steps }: { steps: TimelineStep[] }) {
  const t = useTranslations("Home.stepsUi");
  const wrapRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotionPref();
  const { hasEntered } = useInViewport(wrapRef, { rootMargin: "0px 0px -10% 0px", threshold: 0.15 });

  // Calm single-pass progression (0 -> 1 -> 2 -> 3 completed) — settles cleanly with zero endless loop
  const [progressStep, setProgressStep] = useState<number>(0);

  useEffect(() => {
    if (reducedMotion || !hasEntered) return;

    const timers = [
      window.setTimeout(() => setProgressStep(1), 650),
      window.setTimeout(() => setProgressStep(2), 1550),
      window.setTimeout(() => setProgressStep(3), 2450),
    ];

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [hasEntered, reducedMotion]);

  const effectiveStep = reducedMotion ? 3 : progressStep;

  const stages: [StepStage, StepStage, StepStage] = [
    effectiveStep >= 1 ? "done" : hasEntered ? "active" : "idle",
    effectiveStep >= 2 ? "done" : effectiveStep === 1 ? "active" : "idle",
    effectiveStep >= 3 ? "done" : effectiveStep === 2 ? "active" : "idle",
  ];

  const chipCopy = [
    stages[0] === "done" ? t("step1Done") : t("step1Chip"),
    stages[1] === "done" ? t("step2Done") : t("step2Chip"),
    stages[2] === "done" ? t("step3Done") : t("step3Chip"),
  ];

  return (
    <div ref={wrapRef} className="timeline-wrap">
      <ol className="timeline-grid">
        {steps.map((step, idx) => {
          const state = stages[idx];
          const isDone = state === "done";
          const isActive = state === "active";
          const connectorFilled = idx === 0 ? effectiveStep >= 1 : effectiveStep >= 2;

          return (
            <li
              key={step.number}
              className={`timeline-step timeline-step-${state}`}
            >
              {/* Top Row: Clean Badge + Status Chip + Subtle Connector Hairline */}
              <div className="timeline-step-head">
                <div className="timeline-badge-wrap">
                  <span
                    className={`timeline-badge ${isDone ? "done" : isActive ? "active" : ""}`}
                    aria-hidden="true"
                  >
                    <span className="timeline-badge-layer" data-hidden={isDone}>
                      {step.number}
                    </span>
                    <span className="timeline-badge-layer timeline-badge-check" data-visible={isDone}>
                      <Check size={15} strokeWidth={2.3} />
                    </span>
                  </span>
                </div>

                <span className={`timeline-status-chip ${isDone ? "done" : isActive ? "active" : ""}`}>
                  {isDone ? (
                    <Check size={11} strokeWidth={2.4} aria-hidden="true" />
                  ) : (
                    <span className="timeline-status-dot" aria-hidden="true" />
                  )}
                  <span>{chipCopy[idx]}</span>
                </span>

                {idx < steps.length - 1 ? (
                  <div className="timeline-connector-h" aria-hidden="true">
                    <span
                      className="timeline-connector-fill"
                      style={{ transform: `scaleX(${connectorFilled ? 1 : 0})` }}
                    />
                  </div>
                ) : null}
              </div>

              {/* Compact App-Faithful Mini-Scene (dynamic Light & Dark tokens) */}
              <div className="timeline-mini-stage" aria-hidden="true">
                {idx === 0 ? (
                  <div className="tl-scene-install">
                    <div className="tl-device-mini">
                      <Monitor size={15} strokeWidth={1.75} className="tl-accent-icon" />
                      <div className="tl-mini-bar-track">
                        <span
                          className="tl-mini-bar-fill"
                          style={{ transform: `scaleX(${effectiveStep >= 1 ? 1 : hasEntered ? 0.55 : 0.25})` }}
                        />
                      </div>
                    </div>
                    <div className="tl-device-mini">
                      <Smartphone size={15} strokeWidth={1.75} className="tl-accent-icon" />
                      <div className="tl-mini-bar-track">
                        <span
                          className="tl-mini-bar-fill tl-mini-bar-delay"
                          style={{ transform: `scaleX(${effectiveStep >= 1 ? 1 : hasEntered ? 0.4 : 0.2})` }}
                        />
                      </div>
                    </div>
                  </div>
                ) : idx === 1 ? (
                  <div className="tl-scene-qr">
                    {/* Crisp white QR well matching real Desktop PairingScreen */}
                    <div className="tl-qr-box">
                      <span className="tl-qr-corner tl-qr-tl" />
                      <span className="tl-qr-corner tl-qr-tr" />
                      <span className="tl-qr-corner tl-qr-bl" />
                      <span className="tl-qr-corner tl-qr-br" />
                      <svg width="24" height="24" viewBox="0 0 26 26" className="tl-qr-matrix">
                        <rect x="2" y="2" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
                        <rect x="4.5" y="4.5" width="2" height="2" fill="currentColor" />
                        <rect x="17" y="2" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
                        <rect x="19.5" y="4.5" width="2" height="2" fill="currentColor" />
                        <rect x="2" y="17" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
                        <rect x="4.5" y="19.5" width="2" height="2" fill="currentColor" />
                        <rect x="12" y="11" width="3" height="3" rx="0.5" fill="currentColor" />
                        <rect x="17" y="12" width="3" height="3" rx="0.5" fill="currentColor" />
                        <rect x="12" y="17" width="3" height="3" rx="0.5" fill="currentColor" />
                        <rect x="19" y="18" width="4" height="4" rx="0.6" fill="currentColor" />
                      </svg>
                    </div>
                    <div className="tl-qr-meta">
                      <Wifi size={14} strokeWidth={1.75} className="tl-accent-icon" />
                      <span className="tl-qr-lock-badge" data-visible={effectiveStep >= 2}>
                        <Check size={12} strokeWidth={2.5} />
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="tl-scene-sas">
                    <span className="tl-sas-pill mono-data">482-915</span>
                    <span className="tl-sas-link" data-active={effectiveStep >= 3} />
                    <span className="tl-sas-pill mono-data">482-915</span>
                    <span className="tl-sas-verified" data-visible={effectiveStep >= 3}>
                      <ShieldCheck size={14} strokeWidth={2} />
                    </span>
                  </div>
                )}
              </div>

              <h3>{step.title}</h3>
              <p>{step.description}</p>

              {/* Mobile Vertical Connector between stacked steps */}
              {idx < steps.length - 1 ? (
                <div className="timeline-connector-v" aria-hidden="true">
                  <span
                    className="timeline-connector-v-fill"
                    style={{ transform: `scaleY(${connectorFilled ? 1 : 0})` }}
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
