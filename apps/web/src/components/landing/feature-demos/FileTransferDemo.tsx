"use client";

import { useRef, useState } from "react";
import { Check, FileArchive, FileVideo, Monitor, RefreshCw, Smartphone, Wifi } from "lucide-react";
import { useTranslations } from "next-intl";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

type TransferPhase = "transferring" | "resuming" | "done";

export function FileTransferDemo() {
  const t = useTranslations("Home.daily.files");
  const rootRef = useRef<HTMLDivElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);
  const bytesRef = useRef<HTMLSpanElement>(null);
  const speedRef = useRef<HTMLSpanElement>(null);
  const [phase, setPhase] = useState<TransferPhase>("transferring");

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;

      const writeMetrics = (pct: number, speed: number) => {
        const clamped = Math.max(0, Math.min(100, pct));
        if (pctRef.current) pctRef.current.textContent = `${Math.round(clamped)}%`;
        if (bytesRef.current) {
          const gb = ((clamped / 100) * 1.4).toFixed(2);
          bytesRef.current.textContent = `${gb} GB / 1.40 GB`;
        }
        if (speedRef.current) {
          speedRef.current.textContent = speed > 0 ? `${Math.round(speed)} MB/s` : "-- MB/s";
        }
      };

      const mm = gsap.matchMedia();
      mm.add(
        {
          all: "(min-width: 0px)",
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const reduceMotion = Boolean(context.conditions?.reduceMotion);
          if (reduceMotion) {
            setPhase("done");
            gsap.set("[data-ft-bar]", { scaleX: 1 });
            gsap.set("[data-ft-packet]", { autoAlpha: 0 });
            gsap.set("[data-ft-queue]", { autoAlpha: 1, y: 0 });
            writeMetrics(100, 88);
            return;
          }

          const proxy = { pct: 0, speed: 84 };

          const reset = () => {
            proxy.pct = 0;
            proxy.speed = 84;
            setPhase("transferring");
            writeMetrics(0, 84);
            gsap.set("[data-ft-bar]", { scaleX: 0, transformOrigin: "left center" });
            gsap.set("[data-ft-packet]", { autoAlpha: 0, xPercent: -65 });
            gsap.set("[data-ft-resume-icon]", { rotation: 0 });
            gsap.set("[data-ft-queue]", { autoAlpha: 0.55, y: 4 });
          };

          reset();

          // Continuous subtle packet flow along the Wi-Fi route
          const packetsTl = gsap.timeline({ repeat: -1, paused: true });
          packetsTl.fromTo(
            "[data-ft-packet='1']",
            { autoAlpha: 0, xPercent: -65 },
            {
              autoAlpha: 1,
              xPercent: 65,
              duration: 0.95,
              ease: "none",
              force3D: true,
              keyframes: {
                "0%": { autoAlpha: 0 },
                "20%": { autoAlpha: 1 },
                "80%": { autoAlpha: 1 },
                "100%": { autoAlpha: 0 },
              },
            },
            0,
          );
          packetsTl.fromTo(
            "[data-ft-packet='2']",
            { autoAlpha: 0, xPercent: -65 },
            {
              autoAlpha: 1,
              xPercent: 65,
              duration: 0.95,
              ease: "none",
              force3D: true,
              keyframes: {
                "0%": { autoAlpha: 0 },
                "20%": { autoAlpha: 1 },
                "80%": { autoAlpha: 1 },
                "100%": { autoAlpha: 0 },
              },
            },
            0.46,
          );

          // Main file download + auto-resume + completion loop (~6.6s)
          const tl = gsap.timeline({
            repeat: -1,
            repeatDelay: 0.55,
            paused: true,
          });

          tl.call(reset, undefined, 0);

          // Stage A: Fast LAN transfer 0% -> 58%
          tl.to(
            proxy,
            {
              pct: 58,
              speed: 92,
              duration: 2.05,
              ease: "power1.inOut",
              onUpdate: () => writeMetrics(proxy.pct, proxy.speed),
            },
            0.2,
          );
          tl.to("[data-ft-bar]", { scaleX: 0.58, duration: 2.05, ease: "power1.inOut" }, 0.2);

          // Stage B: Brief Wi-Fi dip -> Automatic resume badge activates cleanly
          tl.call(() => {
            setPhase("resuming");
            writeMetrics(58, 0);
          }, undefined, 2.3);
          tl.to("[data-ft-resume-icon]", { rotation: 360, duration: 0.72, ease: "power2.inOut" }, 2.32);

          // Stage C: Resumes right from 58% -> 100% at full speed
          tl.call(() => setPhase("transferring"), undefined, 3.08);
          tl.to(
            proxy,
            {
              pct: 100,
              speed: 88,
              duration: 1.55,
              ease: "power2.out",
              onUpdate: () => writeMetrics(proxy.pct, proxy.speed),
            },
            3.08,
          );
          tl.to("[data-ft-bar]", { scaleX: 1, duration: 1.55, ease: "power2.out" }, 3.08);

          // Stage D: Completed cleanly + next queued item highlights
          tl.call(() => {
            setPhase("done");
            writeMetrics(100, 88);
          }, undefined, 4.68);
          tl.to("[data-ft-queue]", { autoAlpha: 1, y: 0, duration: 0.35, ease: "power3.out" }, 4.78);
          tl.to({}, { duration: 1.45 }, 5.15);

          ScrollTrigger.create({
            trigger: root,
            start: "top bottom",
            end: "bottom top",
            onEnter: () => {
              tl.play();
              packetsTl.play();
            },
            onEnterBack: () => {
              tl.play();
              packetsTl.play();
            },
            onLeave: () => {
              tl.pause();
              packetsTl.pause();
            },
            onLeaveBack: () => {
              tl.pause();
              packetsTl.pause();
            },
          });

          return () => {
            tl.kill();
            packetsTl.kill();
          };
        },
        root,
      );

      return () => mm.revert();
    },
    { scope: rootRef },
  );

  const statusText =
    phase === "done"
      ? t("mockCompleted")
      : phase === "resuming"
        ? t("mockResuming")
        : t("mockTransferring");

  return (
    <div ref={rootRef} className="feature-visual-frame demo-ft-frame">
      {/* Live LAN Transfer Route Header */}
      <div className="demo-ft-route" aria-hidden>
        <span className="demo-ft-endpoint">
          <Smartphone size={14} strokeWidth={1.75} color="var(--accent-primary)" />
          <span>{t("mockFrom")}</span>
        </span>
        <span className="demo-ft-track">
          <span className="demo-ft-rail">
            <span className="demo-ft-packet" data-ft-packet="1" />
            <span className="demo-ft-packet" data-ft-packet="2" />
          </span>
          <span className="demo-ft-wifi-hub">
            <Wifi size={12} strokeWidth={1.9} />
          </span>
        </span>
        <span className="demo-ft-endpoint">
          <Monitor size={14} strokeWidth={1.75} color="var(--accent-primary)" />
          <span>{t("mockTo")}</span>
        </span>
      </div>

      {/* Primary Active File Row */}
      <div className="demo-ft-file">
        <div className="demo-ft-file-left">
          <span className={`demo-ft-icon ${phase === "done" ? "done" : ""}`} aria-hidden>
            {phase === "done" ? (
              <Check size={16} strokeWidth={2.4} />
            ) : (
              <FileVideo size={16} strokeWidth={1.75} />
            )}
          </span>
          <div style={{ minWidth: 0 }}>
            <div className="demo-ft-name">{t("mockFile")}</div>
            <div className="mono-data demo-ft-metrics">
              <span ref={bytesRef}>0.00 GB / 1.40 GB</span>
              <span>·</span>
              <span ref={speedRef}>84 MB/s</span>
            </div>
          </div>
        </div>
        <span ref={pctRef} className={`mono-data demo-ft-pct ${phase === "done" ? "done" : ""}`}>
          0%
        </span>
      </div>

      {/* GPU Progress Track */}
      <div className="demo-ft-bar-track">
        <div className={`demo-ft-bar-fill ${phase === "done" ? "done" : ""}`} data-ft-bar />
      </div>

      {/* Live Status + Secondary Queue Row */}
      <div className="demo-ft-status-line">
        <span className={`demo-ft-status-label ${phase}`}>
          {phase === "done" ? (
            <Check size={13} strokeWidth={2.2} aria-hidden />
          ) : (
            <RefreshCw size={12} strokeWidth={1.8} data-ft-resume-icon aria-hidden />
          )}
          <span>{statusText}</span>
        </span>
      </div>

      <div className="demo-ft-queue-row" data-ft-queue>
        <span className="demo-ft-queue-file">
          <FileArchive size={13} strokeWidth={1.75} aria-hidden />
          <span>{t("mockNextFile")}</span>
        </span>
        <span className="mono-data demo-ft-queue-tag">{t("mockQueued")}</span>
      </div>

      {/* Footer Guarantees */}
      <div className="demo-ft-footer">
        <span className="demo-ft-guarantee">
          <Check size={14} strokeWidth={2} color="var(--status-connected)" aria-hidden />
          {t("mockOriginal")}
        </span>
        <span className={`demo-ft-guarantee ${phase === "resuming" ? "highlight" : ""}`}>
          <RefreshCw size={13} strokeWidth={1.75} color="var(--accent-primary)" aria-hidden />
          {t("mockResume")}
        </span>
      </div>
    </div>
  );
}
