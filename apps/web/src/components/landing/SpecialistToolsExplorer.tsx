"use client";

import { useRef, useState } from "react";
import {
  Activity,
  Barcode,
  Check,
  ClipboardCheck,
  Clock,
  Cpu,
  Mic,
  ScanLine,
  ScrollText,
  Zap,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const toolList = [
  { key: "scanner", Icon: ScanLine },
  { key: "barcode", Icon: Barcode },
  { key: "dictation", Icon: Mic },
  { key: "teleprompter", Icon: ScrollText },
  { key: "monitor", Icon: Activity },
] as const;

type ToolKey = (typeof toolList)[number]["key"];

const BARCODE_SAMPLE = "34191.79001 01043.510047";

export function SpecialistToolsExplorer() {
  const t = useTranslations("Home.tools");
  const [selected, setSelected] = useState<ToolKey>("scanner");
  const detailRef = useRef<HTMLDivElement>(null);

  // Direct DOM refs for 60fps typing & telemetry counters (zero React re-renders per frame)
  const barcodeDigitsRef = useRef<HTMLSpanElement>(null);
  const voiceQuoteRef = useRef<HTMLSpanElement>(null);
  const prompterTimerRef = useRef<HTMLSpanElement>(null);
  const cpuValRef = useRef<HTMLSpanElement>(null);
  const ramValRef = useRef<HTMLSpanElement>(null);

  const voiceQuote = t("items.dictation.vizQuote");

  useGSAP(
    () => {
      const panel = detailRef.current;
      if (!panel) return;

      const mm = gsap.matchMedia();
      mm.add(
        {
          all: "(min-width: 0px)",
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const reduceMotion = Boolean(context.conditions?.reduceMotion);

          if (!reduceMotion) {
            gsap.fromTo(
              panel,
              { opacity: 0, y: 6 },
              { opacity: 1, y: 0, duration: 0.18, ease: "power3.out", clearProps: "transform,opacity" },
            );
          }

          const tl = gsap.timeline({
            repeat: reduceMotion ? 0 : -1,
            paused: true,
            defaults: { ease: "power3.out" },
          });

          // ----------------------------------------------------------
          // TOOL 1: Scanner -> Ctrl+V (Laser sweep + contrast pop + beam + paste)
          // ----------------------------------------------------------
          if (selected === "scanner") {
            gsap.set("[data-t-scan-line]", { y: 0, autoAlpha: 0 });
            gsap.set("[data-t-scan-flash]", { autoAlpha: 0 });
            gsap.set("[data-t-scan-beam]", { xPercent: -110, autoAlpha: 0 });
            gsap.set("[data-t-scan-target]", { scale: 0.96, opacity: 0.65 });
            gsap.set("[data-t-scan-check]", { scale: 0.6, autoAlpha: 0 });
            gsap.set("[data-t-scan-doc-line]", { opacity: 0.35 });

            tl.fromTo(
              "[data-t-scan-line]",
              { y: 2, autoAlpha: 0.95 },
              { y: 42, autoAlpha: 0.95, duration: 1.05, ease: "power1.inOut", immediateRender: false },
              0.3,
            );
            tl.to("[data-t-scan-doc-line]", { opacity: 0.92, stagger: 0.14, duration: 0.25 }, 0.45);
            tl.set("[data-t-scan-line]", { autoAlpha: 0 }, 1.36);
            tl.fromTo(
              "[data-t-scan-flash]",
              { autoAlpha: 0.36 },
              { autoAlpha: 0, duration: 0.32, ease: "power2.out", immediateRender: false },
              1.35,
            );
            tl.fromTo(
              "[data-t-scan-beam]",
              { xPercent: -110, autoAlpha: 0 },
              { xPercent: 110, autoAlpha: 1, duration: 0.6, ease: "power2.inOut", immediateRender: false },
              1.52,
            );
            tl.set("[data-t-scan-beam]", { autoAlpha: 0 }, 2.14);
            tl.to("[data-t-scan-target]", { scale: 1.03, opacity: 1, duration: 0.2 }, 1.92);
            tl.to("[data-t-scan-target]", { scale: 1, duration: 0.22 }, 2.14);
            tl.to("[data-t-scan-check]", { scale: 1, autoAlpha: 1, duration: 0.26, ease: "back.out(1.7)" }, 2.02);
            tl.addLabel("peak", 2.45);
            tl.to("[data-t-scan-target]", { opacity: 0.65, scale: 0.96, duration: 0.3 }, 3.85);
            tl.to("[data-t-scan-check]", { autoAlpha: 0, scale: 0.7, duration: 0.25 }, 3.85);
            tl.to("[data-t-scan-doc-line]", { opacity: 0.35, duration: 0.25 }, 3.85);
            tl.to({}, { duration: 0.35 });
          }

          // ----------------------------------------------------------
          // TOOL 2: Barcode & Bill Reader -> PC (Laser lock + beam + live digits)
          // ----------------------------------------------------------
          if (selected === "barcode") {
            const writeDigits = (ratio: number) => {
              if (!barcodeDigitsRef.current) return;
              const n = Math.round(ratio * BARCODE_SAMPLE.length);
              barcodeDigitsRef.current.textContent = BARCODE_SAMPLE.slice(0, Math.max(0, n));
            };
            const proxy = { r: 0 };
            writeDigits(0);

            gsap.set("[data-t-bc-laser]", { y: 0, autoAlpha: 0 });
            gsap.set("[data-t-bc-beam]", { xPercent: -110, autoAlpha: 0 });
            gsap.set("[data-t-bc-badge]", { autoAlpha: 0, y: 5 });

            tl.call(() => {
              proxy.r = 0;
              writeDigits(0);
            }, undefined, 0);
            tl.fromTo(
              "[data-t-bc-laser]",
              { y: 2, autoAlpha: 0.95 },
              { y: 36, autoAlpha: 0.95, duration: 0.72, yoyo: true, repeat: 1, ease: "sine.inOut", immediateRender: false },
              0.22,
            );
            tl.to("[data-t-bc-frame]", { scale: 1.03, duration: 0.14 }, 1.68);
            tl.to("[data-t-bc-frame]", { scale: 1, duration: 0.18 }, 1.82);
            tl.set("[data-t-bc-laser]", { autoAlpha: 0 }, 1.75);
            tl.fromTo(
              "[data-t-bc-beam]",
              { xPercent: -110, autoAlpha: 0 },
              { xPercent: 110, autoAlpha: 1, duration: 0.55, ease: "power2.inOut", immediateRender: false },
              1.76,
            );
            tl.set("[data-t-bc-beam]", { autoAlpha: 0 }, 2.32);
            tl.fromTo(
              proxy,
              { r: 0 },
              {
                r: 1,
                duration: 0.85,
                ease: "none",
                immediateRender: false,
                onUpdate: () => writeDigits(proxy.r),
              },
              2.05,
            );
            tl.to("[data-t-bc-badge]", { autoAlpha: 1, y: 0, duration: 0.28 }, 2.85);
            tl.addLabel("peak", 3.15);
            tl.to("[data-t-bc-badge]", { autoAlpha: 0, y: 4, duration: 0.25 }, 4.25);
            tl.to({}, { duration: 0.3 });
          }

          // ----------------------------------------------------------
          // TOOL 3: Voice Dictation -> PC (Concentric mic ripples + wave + live typing)
          // ----------------------------------------------------------
          if (selected === "dictation") {
            const writeVoice = (ratio: number) => {
              if (!voiceQuoteRef.current) return;
              const n = Math.round(ratio * voiceQuote.length);
              voiceQuoteRef.current.textContent = voiceQuote.slice(0, n);
            };
            const proxy = { r: 0 };
            writeVoice(0);

            gsap.set("[data-t-voice-ring]", { scale: 0.9, autoAlpha: 0 });
            gsap.set("[data-t-wave-bar]", { scaleY: 0.28, transformOrigin: "center center" });

            tl.call(() => {
              proxy.r = 0;
              writeVoice(0);
            }, undefined, 0);

            tl.fromTo(
              "[data-t-voice-ring]",
              { scale: 0.95, autoAlpha: 0.7 },
              {
                scale: 1.75,
                autoAlpha: 0,
                duration: 0.95,
                stagger: 0.32,
                repeat: 2,
                ease: "power2.out",
                immediateRender: false,
              },
              0.2,
            );
            tl.to(
              "[data-t-wave-bar]",
              {
                scaleY: 1,
                duration: 0.24,
                stagger: { each: 0.06, from: "center", repeat: 7, yoyo: true },
                ease: "sine.inOut",
              },
              0.25,
            );
            tl.fromTo(
              proxy,
              { r: 0 },
              {
                r: 1,
                duration: 2.15,
                ease: "none",
                immediateRender: false,
                onUpdate: () => writeVoice(proxy.r),
              },
              0.42,
            );
            tl.to("[data-t-voice-box]", { borderColor: "rgba(249, 115, 22, 0.55)", duration: 0.25 }, 2.62);
            tl.addLabel("peak", 2.85);
            tl.to("[data-t-voice-box]", { borderColor: "rgba(255, 255, 255, 0.08)", duration: 0.3 }, 4.05);
            tl.to({}, { duration: 0.4 });
          }

          // ----------------------------------------------------------
          // TOOL 4: Teleprompter (Smooth scrolling script + live clock + slide cue)
          // ----------------------------------------------------------
          if (selected === "teleprompter") {
            const setClock = (sec: number) => {
              if (!prompterTimerRef.current) return;
              const s = Math.floor(sec);
              const mins = Math.floor(s / 60).toString().padStart(2, "0");
              const secs = (s % 60).toString().padStart(2, "0");
              prompterTimerRef.current.textContent = `${mins}:${secs}`;
            };
            const clockProxy = { s: 252 }; // 04:12
            setClock(252);

            gsap.set("[data-t-prompt-track]", { y: 0 });

            tl.call(() => {
              clockProxy.s = 252;
              setClock(252);
            }, undefined, 0);
            tl.fromTo(
              clockProxy,
              { s: 252 },
              {
                s: 257,
                duration: 4.5,
                ease: "none",
                immediateRender: false,
                onUpdate: () => setClock(clockProxy.s),
              },
              0.1,
            );
            tl.to("[data-t-prompt-track]", { y: -26, duration: 1.35, ease: "power1.inOut" }, 0.45);
            tl.to("[data-t-prompt-track]", { y: -52, duration: 1.35, ease: "power1.inOut" }, 2.05);
            tl.to("[data-t-prompt-pill]", { scale: 0.94, duration: 0.1 }, 3.35);
            tl.to("[data-t-prompt-pill]", { scale: 1, duration: 0.18 }, 3.47);
            tl.addLabel("peak", 2.35);
            tl.to("[data-t-prompt-track]", { y: 0, duration: 0.65, ease: "power2.inOut" }, 4.05);
            tl.to({}, { duration: 0.3 });
          }

          // ----------------------------------------------------------
          // TOOL 5: CPU/RAM Monitor + Custom Macros (Breathing gauges + keycap press)
          // ----------------------------------------------------------
          if (selected === "monitor") {
            const statsProxy = { cpu: 24, ram: 8.2 };
            const renderStats = () => {
              if (cpuValRef.current) cpuValRef.current.textContent = `CPU ${Math.round(statsProxy.cpu)}%`;
              if (ramValRef.current) ramValRef.current.textContent = `RAM ${statsProxy.ram.toFixed(1)} / 16 GB`;
            };
            renderStats();

            gsap.set("[data-t-cpu-fill]", { scaleX: 0.24, transformOrigin: "left center" });
            gsap.set("[data-t-ram-fill]", { scaleX: 8.2 / 16, transformOrigin: "left center" });
            gsap.set("[data-t-macro-key]", { borderColor: "rgba(255, 255, 255, 0.1)" });

            tl.to(statsProxy, { cpu: 52, ram: 9.8, duration: 1.35, ease: "sine.inOut", onUpdate: renderStats }, 0.25);
            tl.to("[data-t-cpu-fill]", { scaleX: 0.52, duration: 1.35, ease: "sine.inOut" }, 0.25);
            tl.to("[data-t-ram-fill]", { scaleX: 9.8 / 16, duration: 1.35, ease: "sine.inOut" }, 0.25);

            // Macro 1 tactile trigger
            tl.to("[data-t-macro-key='0']", { scale: 0.94, borderColor: "rgba(249, 115, 22, 0.7)", duration: 0.12 }, 1.15);
            tl.to("[data-t-macro-key='0']", { scale: 1, duration: 0.18 }, 1.28);
            tl.to("[data-t-macro-key='0']", { borderColor: "rgba(255, 255, 255, 0.1)", duration: 0.35 }, 1.95);

            tl.to(statsProxy, { cpu: 36, ram: 8.9, duration: 1.25, ease: "sine.inOut", onUpdate: renderStats }, 1.85);
            tl.to("[data-t-cpu-fill]", { scaleX: 0.36, duration: 1.25, ease: "sine.inOut" }, 1.85);
            tl.to("[data-t-ram-fill]", { scaleX: 8.9 / 16, duration: 1.25, ease: "sine.inOut" }, 1.85);

            // Macro 2 tactile trigger
            tl.to("[data-t-macro-key='1']", { scale: 0.94, borderColor: "rgba(249, 115, 22, 0.7)", duration: 0.12 }, 2.55);
            tl.to("[data-t-macro-key='1']", { scale: 1, duration: 0.18 }, 2.68);
            tl.addLabel("peak", 2.75);
            tl.to("[data-t-macro-key='1']", { borderColor: "rgba(255, 255, 255, 0.1)", duration: 0.35 }, 3.35);

            tl.to(statsProxy, { cpu: 24, ram: 8.2, duration: 1.1, ease: "sine.inOut", onUpdate: renderStats }, 3.4);
            tl.to("[data-t-cpu-fill]", { scaleX: 0.24, duration: 1.1, ease: "sine.inOut" }, 3.4);
            tl.to("[data-t-ram-fill]", { scaleX: 8.2 / 16, duration: 1.1, ease: "sine.inOut" }, 3.4);
          }

          if (reduceMotion) {
            tl.seek("peak");
            tl.pause();
            if (selected === "barcode" && barcodeDigitsRef.current) {
              barcodeDigitsRef.current.textContent = BARCODE_SAMPLE;
            }
            if (selected === "dictation" && voiceQuoteRef.current) {
              voiceQuoteRef.current.textContent = voiceQuote;
            }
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
        },
        panel,
      );

      return () => mm.revert();
    },
    { scope: detailRef, dependencies: [selected, voiceQuote] },
  );

  const activeTool = toolList.find((item) => item.key === selected) ?? toolList[0];
  const ActiveIcon = activeTool.Icon;

  return (
    <div className="tools-explorer">
      {/* Left Selectable List (Desktop) / Horizontal Scrollable Pills (Mobile) */}
      <div className="tools-rail" role="tablist" aria-label={t("railAria")}>
        {toolList.map(({ key, Icon }, index) => {
          const isActive = key === selected;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={isActive ? "tools-rail-item active" : "tools-rail-item"}
              onClick={() => setSelected(key)}
            >
              <span className="tools-rail-icon" aria-hidden>
                <Icon size={17} strokeWidth={1.75} />
              </span>
              <span className="tools-rail-copy">
                <span className="tools-rail-audience">{t(`items.${key}.audience`)}</span>
                <strong>{t(`items.${key}.title`)}</strong>
              </span>
              <span className="tools-rail-num mono-data" aria-hidden>
                {`0${index + 1}`}
              </span>
            </button>
          );
        })}
      </div>

      {/* Right Editorial Detail Panel */}
      <div ref={detailRef} className="tools-detail" role="tabpanel">
        <div className="tools-detail-head">
          <span className="tools-detail-badge">
            <ActiveIcon size={15} strokeWidth={1.85} aria-hidden />
            <span>{t(`items.${selected}.audience`)}</span>
          </span>
          <h3>{t(`items.${selected}.title`)}</h3>
          <p>{t(`items.${selected}.summary`)}</p>
        </div>

        {/* Clean 3-Step Practical Workflow */}
        <ol className="tools-steps">
          {[1, 2, 3].map((stepNum) => (
            <li key={stepNum}>
              <span className="mono-data">{`0${stepNum}`}</span>
              <span>{t(`items.${selected}.steps.${stepNum}`)}</span>
            </li>
          ))}
        </ol>

        {/* Bespoke Looping Animated Micro-Visualization per Tool */}
        <div className="tools-visual" aria-hidden>
          {selected === "scanner" && (
            <div className="tool-viz tool-viz-scanner">
              <div className="tool-viz-doc">
                <span className="tool-viz-corner tl" />
                <span className="tool-viz-corner tr" />
                <span className="tool-viz-corner bl" />
                <span className="tool-viz-corner br" />
                <span className="tool-viz-scan-sweep" data-t-scan-line />
                <span className="tool-viz-scan-flash" data-t-scan-flash />
                <ScanLine size={15} strokeWidth={1.8} color="#F97316" />
                <div className="tool-viz-lines">
                  <span data-t-scan-doc-line style={{ width: "84%" }} />
                  <span data-t-scan-doc-line style={{ width: "62%" }} />
                  <span data-t-scan-doc-line style={{ width: "76%" }} />
                </div>
              </div>

              <span className="tool-viz-beam">
                <span className="tool-viz-beam-pulse" data-t-scan-beam />
              </span>

              <div className="tool-viz-target" data-t-scan-target>
                <span className="tool-viz-check-badge" data-t-scan-check>
                  <ClipboardCheck size={15} strokeWidth={2} color="#10B981" />
                </span>
                <div>
                  <strong className="mono-data">Ctrl + V</strong>
                  <small>{t("items.scanner.vizBadge")}</small>
                </div>
              </div>
            </div>
          )}

          {selected === "barcode" && (
            <div className="tool-viz tool-viz-barcode">
              <div className="tool-viz-bars-frame" data-t-bc-frame>
                <span className="tool-viz-corner tl" />
                <span className="tool-viz-corner tr" />
                <span className="tool-viz-corner bl" />
                <span className="tool-viz-corner br" />
                <span className="tool-viz-bc-laser" data-t-bc-laser />
                <div className="tool-viz-bars">
                  {[3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 2, 1, 3].map((w, idx) => (
                    <span key={idx} style={{ width: `${w * 2}px` }} />
                  ))}
                </div>
              </div>

              <span className="tool-viz-beam">
                <span className="tool-viz-beam-pulse" data-t-bc-beam />
              </span>

              <div className="tool-viz-code-pill">
                <span className="mono-data tool-viz-digits-line">
                  <span ref={barcodeDigitsRef}>{BARCODE_SAMPLE}</span>
                  <span className="demo-typing-caret" />
                </span>
                <small data-t-bc-badge>
                  <Check size={11} strokeWidth={2.3} color="#10B981" />
                  {t("items.barcode.vizBadge")}
                </small>
              </div>
            </div>
          )}

          {selected === "dictation" && (
            <div className="tool-viz tool-viz-voice">
              <div className="tool-viz-mic-wrap">
                <span className="tool-viz-mic-ripple" data-t-voice-ring />
                <span className="tool-viz-mic-ripple" data-t-voice-ring />
                <span className="tool-viz-mic-ring">
                  <Mic size={15} strokeWidth={1.9} color="#F97316" />
                </span>
              </div>
              <div className="tool-viz-wave">
                {[38, 72, 95, 58, 90, 66, 46, 80, 52].map((h, idx) => (
                  <span key={idx} data-t-wave-bar style={{ height: `${h}%` }} />
                ))}
              </div>
              <div className="tool-viz-transcript" data-t-voice-box>
                <span ref={voiceQuoteRef}>{voiceQuote}</span>
                <span className="demo-typing-caret" />
              </div>
            </div>
          )}

          {selected === "teleprompter" && (
            <div className="tool-viz tool-viz-prompter">
              <div className="tool-viz-prompter-top">
                <span className="mono-data">
                  <Clock size={12} strokeWidth={1.85} color="#F97316" />
                  <span ref={prompterTimerRef}>04:12</span>
                </span>
                <span className="tool-viz-prompter-pill" data-t-prompt-pill>
                  {t("items.teleprompter.vizBadge")}
                </span>
              </div>
              <div className="tool-viz-prompter-window">
                <span className="tool-viz-prompter-band" />
                <span className="tool-viz-prompter-rail" />
                <div className="tool-viz-prompter-track" data-t-prompt-track>
                  <span>{t("items.teleprompter.vizLine1")}</span>
                  <span>{t("items.teleprompter.vizLine2")}</span>
                  <span>{t("items.teleprompter.vizLine3")}</span>
                  <span>{t("items.teleprompter.vizLine4")}</span>
                </div>
              </div>
            </div>
          )}

          {selected === "monitor" && (
            <div className="tool-viz tool-viz-monitor">
              <div className="tool-viz-metrics">
                <div className="tool-viz-metric-row">
                  <span className="mono-data">
                    <Cpu size={12} strokeWidth={1.85} color="#F97316" />
                    <span ref={cpuValRef}>CPU 24%</span>
                  </span>
                  <div className="tool-viz-bar">
                    <span data-t-cpu-fill />
                  </div>
                </div>
                <div className="tool-viz-metric-row">
                  <span className="mono-data">
                    <Activity size={12} strokeWidth={1.85} color="#F97316" />
                    <span ref={ramValRef}>RAM 8.2 / 16 GB</span>
                  </span>
                  <div className="tool-viz-bar">
                    <span data-t-ram-fill />
                  </div>
                </div>
              </div>
              <div className="tool-viz-macros">
                <div className="tool-viz-keycaps">
                  <span className="tool-viz-keycap" data-t-macro-key="0">
                    <Zap size={11} strokeWidth={2} color="#F97316" />
                    <span className="mono-data">Ctrl+Alt+R</span>
                    <small>{t("items.monitor.vizMacro1")}</small>
                  </span>
                  <span className="tool-viz-keycap" data-t-macro-key="1">
                    <Zap size={11} strokeWidth={2} color="#F97316" />
                    <span className="mono-data">Ctrl+Shift+M</span>
                    <small>{t("items.monitor.vizMacro2")}</small>
                  </span>
                </div>
                <span className="tool-viz-zero-badge">{t("items.monitor.vizBadge")}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
