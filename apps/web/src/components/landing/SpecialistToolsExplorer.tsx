"use client";

import { useEffect, useRef, useState } from "react";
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
import { useInViewport, useReducedMotionPref } from "@/components/motion/useShowcaseLifecycle";

const toolList = [
  { key: "scanner", Icon: ScanLine },
  { key: "barcode", Icon: Barcode },
  { key: "dictation", Icon: Mic },
  { key: "teleprompter", Icon: ScrollText },
  { key: "monitor", Icon: Activity },
] as const;

type ToolKey = (typeof toolList)[number]["key"];

const BARCODE_SAMPLE = "34191.79001 01043.510047";

/**
 * Specialist Tools Explorer — dynamic Light/Dark app-faithful preview surface.
 * Each tool plays a single calm transition on selection/view and settles cleanly
 * (zero camera flash bursts, zero concentric ripples, zero bouncing audio bars).
 */
export function SpecialistToolsExplorer() {
  const t = useTranslations("Home.tools");
  const detailRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotionPref();
  const { hasEntered } = useInViewport(detailRef, { threshold: 0.15 });

  const [selected, setSelected] = useState<ToolKey>("scanner");
  const [settled, setSettled] = useState(false);

  // Trigger a single quiet settle transition whenever a tool is viewed or switched
  useEffect(() => {
    if (!hasEntered || reducedMotion) return;
    const timer = window.setTimeout(() => setSettled(true), 220);
    return () => window.clearTimeout(timer);
  }, [selected, hasEntered, reducedMotion]);

  const isSettled = reducedMotion ? true : settled;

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
              onClick={() => {
                if (key !== selected) {
                  setSelected(key);
                  setSettled(false);
                }
              }}
            >
              <span className="tools-rail-icon" aria-hidden="true">
                <Icon size={17} strokeWidth={1.75} />
              </span>
              <span className="tools-rail-copy">
                <span className="tools-rail-audience">{t(`items.${key}.audience`)}</span>
                <strong>{t(`items.${key}.title`)}</strong>
              </span>
              <span className="tools-rail-num mono-data" aria-hidden="true">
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
            <ActiveIcon size={15} strokeWidth={1.85} aria-hidden="true" />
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

        {/* Quiet, App-Faithful Dynamic Light/Dark Micro-Preview */}
        <div className="tools-visual" data-settled={isSettled} aria-hidden="true">
          {selected === "scanner" && (
            <div className="tool-viz tool-viz-scanner">
              <div className="tool-viz-doc">
                <span className="tool-viz-corner tl" />
                <span className="tool-viz-corner tr" />
                <span className="tool-viz-corner bl" />
                <span className="tool-viz-corner br" />
                <ScanLine size={15} strokeWidth={1.8} className="stage-icon-accent" />
                <div className="tool-viz-lines">
                  <span style={{ width: "84%" }} />
                  <span style={{ width: "62%" }} />
                  <span style={{ width: "76%" }} />
                </div>
              </div>

              <span className="tool-viz-beam" />

              <div className="tool-viz-target" data-ready={settled}>
                <ClipboardCheck size={15} strokeWidth={2} className="stage-icon-connected" />
                <div>
                  <strong className="mono-data">Ctrl + V</strong>
                  <small>{t("items.scanner.vizBadge")}</small>
                </div>
              </div>
            </div>
          )}

          {selected === "barcode" && (
            <div className="tool-viz tool-viz-barcode">
              <div className="tool-viz-bars-frame">
                <span className="tool-viz-corner tl" />
                <span className="tool-viz-corner tr" />
                <span className="tool-viz-corner bl" />
                <span className="tool-viz-corner br" />
                <div className="tool-viz-bars">
                  {[3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 2, 1, 3].map((w, idx) => (
                    <span key={idx} style={{ width: `${w * 2}px` }} />
                  ))}
                </div>
              </div>

              <span className="tool-viz-beam" />

              <div className="tool-viz-code-pill">
                <span className="mono-data tool-viz-digits-line">{BARCODE_SAMPLE}</span>
                <small>
                  <Check size={11} strokeWidth={2.3} className="stage-icon-connected" />
                  {t("items.barcode.vizBadge")}
                </small>
              </div>
            </div>
          )}

          {selected === "dictation" && (
            <div className="tool-viz tool-viz-voice">
              <span className="tool-viz-mic-ring">
                <Mic size={15} strokeWidth={1.85} className="stage-icon-accent" />
              </span>
              <div className="tool-viz-wave">
                {[38, 68, 92, 54, 84, 62, 42].map((h, idx) => (
                  <span key={idx} style={{ height: `${h}%` }} />
                ))}
              </div>
              <div className="tool-viz-transcript">
                <span>{t("items.dictation.vizQuote")}</span>
              </div>
            </div>
          )}

          {selected === "teleprompter" && (
            <div className="tool-viz tool-viz-prompter">
              <div className="tool-viz-prompter-top">
                <span className="mono-data">
                  <Clock size={12} strokeWidth={1.85} className="stage-icon-accent" />
                  <span>04:12</span>
                </span>
                <span className="tool-viz-prompter-pill">
                  {t("items.teleprompter.vizBadge")}
                </span>
              </div>
              <div className="tool-viz-prompter-window">
                <span className="tool-viz-prompter-band" />
                <span className="tool-viz-prompter-rail" />
                <div
                  className="tool-viz-prompter-track"
                  style={{ transform: `translateY(${settled ? "-22px" : "0px"})` }}
                >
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
                    <Cpu size={12} strokeWidth={1.85} className="stage-icon-accent" />
                    <span>CPU 34%</span>
                  </span>
                  <div className="tool-viz-bar">
                    <span style={{ transform: `scaleX(${settled ? 0.34 : 0.16})` }} />
                  </div>
                </div>
                <div className="tool-viz-metric-row">
                  <span className="mono-data">
                    <Activity size={12} strokeWidth={1.85} className="stage-icon-accent" />
                    <span>RAM 8.6 / 16 GB</span>
                  </span>
                  <div className="tool-viz-bar">
                    <span style={{ transform: `scaleX(${settled ? 8.6 / 16 : 0.25})` }} />
                  </div>
                </div>
              </div>
              <div className="tool-viz-macros">
                <div className="tool-viz-keycaps">
                  <span className="tool-viz-keycap">
                    <Zap size={11} strokeWidth={2} className="stage-icon-accent" />
                    <span className="mono-data">Ctrl+Alt+R</span>
                    <small>{t("items.monitor.vizMacro1")}</small>
                  </span>
                  <span className="tool-viz-keycap">
                    <Zap size={11} strokeWidth={2} className="stage-icon-accent" />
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
