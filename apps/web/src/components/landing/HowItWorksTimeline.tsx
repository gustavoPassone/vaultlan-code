"use client";

import { useRef, useState } from "react";
import { Check, Monitor, ShieldCheck, Smartphone, Wifi } from "lucide-react";
import { useTranslations } from "next-intl";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

export type TimelineStep = {
  number: string;
  title: string;
  description: string;
};

type StepStage = "idle" | "active" | "done";

export function HowItWorksTimeline({ steps }: { steps: TimelineStep[] }) {
  const t = useTranslations("Home.stepsUi");
  const wrapRef = useRef<HTMLDivElement>(null);
  const [stages, setStages] = useState<[StepStage, StepStage, StepStage]>([
    "active",
    "idle",
    "idle",
  ]);

  useGSAP(
    () => {
      const root = wrapRef.current;
      if (!root) return;

      const mm = gsap.matchMedia();
      mm.add(
        {
          all: "(min-width: 0px)",
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const reduceMotion = Boolean(context.conditions?.reduceMotion);

          if (reduceMotion) {
            setStages(["done", "done", "done"]);
            gsap.set("[data-connector-fill]", { scaleX: 1 });
            gsap.set("[data-connector-v-fill]", { scaleY: 1 });
            gsap.set("[data-install-bar]", { scaleX: 1 });
            gsap.set("[data-step-check]", { autoAlpha: 1, scale: 1 });
            gsap.set("[data-step-num]", { autoAlpha: 0 });
            gsap.set("[data-step-ring], [data-connector-pulse]", { autoAlpha: 0 });
            gsap.set("[data-qr-laser]", { autoAlpha: 0 });
            gsap.set("[data-qr-lock], [data-sas-verified]", { autoAlpha: 1, scale: 1 });
            return;
          }

          // Entrance reveal (runs once when scrolled into view)
          gsap.from("[data-timeline-step]", {
            y: 20,
            opacity: 0,
            duration: 0.65,
            stagger: 0.1,
            ease: "power3.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: root,
              start: "top 84%",
              once: true,
            },
          });

          // Initial calm states for loop cycle (GPU-only props)
          const resetVisuals = () => {
            gsap.set("[data-connector-fill]", { scaleX: 0, transformOrigin: "left center" });
            gsap.set("[data-connector-v-fill]", { scaleY: 0, transformOrigin: "top center" });
            gsap.set("[data-connector-pulse]", { autoAlpha: 0, xPercent: -65 });
            gsap.set("[data-step-ring]", { autoAlpha: 0, scale: 0.88 });
            gsap.set("[data-step-check]", { autoAlpha: 0, scale: 0.65 });
            gsap.set("[data-step-num]", { autoAlpha: 1, scale: 1 });
            gsap.set("[data-install-bar]", { scaleX: 0, transformOrigin: "left center" });
            gsap.set("[data-qr-laser]", { autoAlpha: 0, y: -15 });
            gsap.set("[data-qr-lock]", { autoAlpha: 0, scale: 0.72 });
            gsap.set("[data-sas-pulse]", { autoAlpha: 0, xPercent: -60 });
            gsap.set("[data-sas-verified]", { autoAlpha: 0, scale: 0.75 });
          };

          resetVisuals();

          // Continuous 3-step completion loop (~10.5s per full cycle)
          const loop = gsap.timeline({
            repeat: -1,
            repeatDelay: 0.65,
            paused: true,
            defaults: { ease: "power3.out" },
          });

          // ---- STEP 01: Install on PC & Phone ----
          loop.call(() => {
            resetVisuals();
            setStages(["active", "idle", "idle"]);
          }, undefined, 0);

          loop.fromTo(
            "[data-step-ring='0']",
            { autoAlpha: 0.75, scale: 0.92 },
            { autoAlpha: 0, scale: 1.55, duration: 1.05, repeat: 1, ease: "power2.out", force3D: true },
            0.1,
          );
          loop.fromTo(
            "[data-install-bar='pc']",
            { scaleX: 0 },
            { scaleX: 1, duration: 1.25, ease: "power2.inOut" },
            0.25,
          );
          loop.fromTo(
            "[data-install-bar='phone']",
            { scaleX: 0 },
            { scaleX: 1, duration: 1.35, ease: "power2.inOut" },
            0.4,
          );

          // Step 01 completes -> morph badge to Check
          loop.call(() => setStages(["done", "idle", "idle"]), undefined, 1.9);
          loop.to("[data-step-num='0']", { autoAlpha: 0, scale: 0.65, duration: 0.2 }, 1.9);
          loop.to("[data-step-check='0']", { autoAlpha: 1, scale: 1, duration: 0.3, ease: "back.out(2)" }, 1.98);

          // Connector 0 -> 1 fills & shoots orange signal packet to Step 02
          loop.to("[data-connector-fill='0']", { scaleX: 1, duration: 0.8, ease: "power2.inOut" }, 2.15);
          loop.to("[data-connector-v-fill='0']", { scaleY: 1, duration: 0.8, ease: "power2.inOut" }, 2.15);
          loop.fromTo(
            "[data-connector-pulse='0']",
            { autoAlpha: 0, xPercent: -65 },
            {
              autoAlpha: 1,
              xPercent: 65,
              duration: 0.72,
              ease: "power2.inOut",
              force3D: true,
              immediateRender: false,
            },
            2.15,
          );
          loop.set("[data-connector-pulse='0']", { autoAlpha: 0 }, 2.9);

          // ---- STEP 02: Scan QR Code on Same Wi-Fi ----
          loop.call(() => setStages(["done", "active", "idle"]), undefined, 2.95);
          loop.fromTo(
            "[data-step-ring='1']",
            { autoAlpha: 0.75, scale: 0.92 },
            { autoAlpha: 0, scale: 1.55, duration: 1.05, repeat: 1, ease: "power2.out", force3D: true },
            3.0,
          );
          loop.to("[data-qr-laser]", { autoAlpha: 1, duration: 0.2 }, 3.05);
          loop.fromTo(
            "[data-qr-laser]",
            { y: -15 },
            { y: 15, duration: 0.68, repeat: 1, yoyo: true, ease: "sine.inOut", force3D: true, immediateRender: false },
            3.15,
          );
          loop.to("[data-qr-laser]", { autoAlpha: 0, duration: 0.2 }, 4.55);
          loop.to("[data-qr-lock]", { autoAlpha: 1, scale: 1, duration: 0.28, ease: "back.out(2)" }, 4.62);

          // Step 02 completes -> morph badge to Check
          loop.call(() => setStages(["done", "done", "idle"]), undefined, 4.8);
          loop.to("[data-step-num='1']", { autoAlpha: 0, scale: 0.65, duration: 0.2 }, 4.8);
          loop.to("[data-step-check='1']", { autoAlpha: 1, scale: 1, duration: 0.3, ease: "back.out(2)" }, 4.88);

          // Connector 1 -> 2 fills & shoots orange signal packet to Step 03
          loop.to("[data-connector-fill='1']", { scaleX: 1, duration: 0.8, ease: "power2.inOut" }, 5.05);
          loop.to("[data-connector-v-fill='1']", { scaleY: 1, duration: 0.8, ease: "power2.inOut" }, 5.05);
          loop.fromTo(
            "[data-connector-pulse='1']",
            { autoAlpha: 0, xPercent: -65 },
            {
              autoAlpha: 1,
              xPercent: 65,
              duration: 0.72,
              ease: "power2.inOut",
              force3D: true,
              immediateRender: false,
            },
            5.05,
          );
          loop.set("[data-connector-pulse='1']", { autoAlpha: 0 }, 5.8);

          // ---- STEP 03: Confirm 6-Digit SAS Code ----
          loop.call(() => setStages(["done", "done", "active"]), undefined, 5.85);
          loop.fromTo(
            "[data-step-ring='2']",
            { autoAlpha: 0.75, scale: 0.92 },
            { autoAlpha: 0, scale: 1.55, duration: 1.05, repeat: 1, ease: "power2.out", force3D: true },
            5.9,
          );
          loop.fromTo(
            "[data-sas-pulse]",
            { autoAlpha: 0, xPercent: -60 },
            {
              autoAlpha: 1,
              xPercent: 60,
              duration: 0.65,
              repeat: 1,
              repeatDelay: 0.18,
              ease: "power2.inOut",
              force3D: true,
              immediateRender: false,
            },
            6.05,
          );
          loop.set("[data-sas-pulse]", { autoAlpha: 0 }, 7.58);
          loop.to("[data-sas-verified]", { autoAlpha: 1, scale: 1, duration: 0.32, ease: "back.out(2)" }, 7.62);

          // Step 03 completes -> all 3 steps green & paired
          loop.call(() => setStages(["done", "done", "done"]), undefined, 7.75);
          loop.to("[data-step-num='2']", { autoAlpha: 0, scale: 0.65, duration: 0.2 }, 7.75);
          loop.to("[data-step-check='2']", { autoAlpha: 1, scale: 1, duration: 0.3, ease: "back.out(2)" }, 7.83);

          // Hold completed celebration briefly before smooth cycle reset
          loop.to({}, { duration: 1.9 }, 8.15);

          // Smart off-viewport auto-pause (0% CPU when scrolled away)
          ScrollTrigger.create({
            trigger: root,
            start: "top bottom",
            end: "bottom top",
            onEnter: () => loop.play(),
            onEnterBack: () => loop.play(),
            onLeave: () => loop.pause(),
            onLeaveBack: () => loop.pause(),
          });

          return () => {
            loop.kill();
          };
        },
        root,
      );

      return () => mm.revert();
    },
    { scope: wrapRef },
  );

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

          return (
            <li
              key={step.number}
              className={`timeline-step timeline-step-${state}`}
              data-timeline-step
            >
              {/* Top Row: Animated Badge + Connector Segment to Next Step */}
              <div className="timeline-step-head">
                <div className="timeline-badge-wrap">
                  <span className="timeline-badge-ring" data-step-ring={idx} aria-hidden />
                  <span
                    className={`timeline-badge ${isDone ? "done" : isActive ? "active" : ""}`}
                    aria-hidden
                  >
                    <span className="timeline-badge-layer" data-step-num={idx}>
                      {step.number}
                    </span>
                    <span className="timeline-badge-layer timeline-badge-check" data-step-check={idx}>
                      <Check size={16} strokeWidth={2.5} />
                    </span>
                  </span>
                </div>

                <span className={`timeline-status-chip ${isDone ? "done" : isActive ? "active" : ""}`}>
                  {isDone ? (
                    <Check size={11} strokeWidth={2.4} aria-hidden />
                  ) : (
                    <span className="timeline-status-dot" aria-hidden />
                  )}
                  <span>{chipCopy[idx]}</span>
                </span>

                {idx < steps.length - 1 ? (
                  <div className="timeline-connector-h" aria-hidden>
                    <span className="timeline-connector-fill" data-connector-fill={idx} />
                    <span className="timeline-connector-pulse" data-connector-pulse={idx} />
                  </div>
                ) : null}
              </div>

              {/* Compact Vector Mini-Scene illustrating each step live */}
              <div className="timeline-mini-stage" aria-hidden>
                {idx === 0 ? (
                  <div className="tl-scene-install">
                    <div className="tl-device-mini">
                      <Monitor size={15} strokeWidth={1.75} className="tl-accent-icon" />
                      <div className="tl-mini-bar-track">
                        <span className="tl-mini-bar-fill" data-install-bar="pc" />
                      </div>
                    </div>
                    <div className="tl-device-mini">
                      <Smartphone size={15} strokeWidth={1.75} className="tl-accent-icon" />
                      <div className="tl-mini-bar-track">
                        <span className="tl-mini-bar-fill" data-install-bar="phone" />
                      </div>
                    </div>
                  </div>
                ) : idx === 1 ? (
                  <div className="tl-scene-qr">
                    <div className="tl-qr-box">
                      <span className="tl-qr-corner tl-qr-tl" />
                      <span className="tl-qr-corner tl-qr-tr" />
                      <span className="tl-qr-corner tl-qr-bl" />
                      <span className="tl-qr-corner tl-qr-br" />
                      <svg width="26" height="26" viewBox="0 0 26 26" className="tl-qr-matrix">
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
                      <span className="tl-qr-laser" data-qr-laser />
                    </div>
                    <div className="tl-qr-meta">
                      <Wifi size={14} strokeWidth={1.75} className="tl-accent-icon" />
                      <span className="tl-qr-lock-badge" data-qr-lock>
                        <Check size={12} strokeWidth={2.5} />
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="tl-scene-sas">
                    <span className="tl-sas-pill mono-data">482-915</span>
                    <span className="tl-sas-link">
                      <span className="tl-sas-pulse" data-sas-pulse />
                    </span>
                    <span className="tl-sas-pill mono-data">482-915</span>
                    <span className="tl-sas-verified" data-sas-verified>
                      <ShieldCheck size={14} strokeWidth={2} />
                    </span>
                  </div>
                )}
              </div>

              <h3>{step.title}</h3>
              <p>{step.description}</p>

              {/* Mobile Vertical Connector between stacked steps */}
              {idx < steps.length - 1 ? (
                <div className="timeline-connector-v" aria-hidden>
                  <span className="timeline-connector-v-fill" data-connector-v-fill={idx} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
