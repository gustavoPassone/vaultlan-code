"use client";

import { useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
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
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

const toolList = [
  { key: "scanner", Icon: ScanLine },
  { key: "barcode", Icon: Barcode },
  { key: "dictation", Icon: Mic },
  { key: "teleprompter", Icon: ScrollText },
  { key: "monitor", Icon: Activity },
] as const;

type ToolKey = (typeof toolList)[number]["key"];

export function SpecialistToolsExplorer() {
  const t = useTranslations("Home.tools");
  const [selected, setSelected] = useState<ToolKey>("scanner");
  const detailRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const panel = detailRef.current;
      if (!panel) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          panel,
          { opacity: 0, y: 6 },
          { opacity: 1, y: 0, duration: 0.18, ease: "power3.out", clearProps: "transform,opacity" },
        );
      });
      return () => mm.revert();
    },
    { scope: detailRef, dependencies: [selected] },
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

        {/* Bespoke Crisp Vector Micro-Visualization per Tool */}
        <div className="tools-visual" aria-hidden>
          {selected === "scanner" && (
            <div className="tool-viz tool-viz-scanner">
              <div className="tool-viz-doc">
                <ScanLine size={15} strokeWidth={1.8} color="#F97316" />
                <div className="tool-viz-lines">
                  <span style={{ width: "84%" }} />
                  <span style={{ width: "62%" }} />
                  <span style={{ width: "76%" }} />
                </div>
              </div>
              <ArrowRight size={15} strokeWidth={2} color="#F97316" />
              <div className="tool-viz-target">
                <ClipboardCheck size={15} strokeWidth={1.9} color="#10B981" />
                <div>
                  <strong className="mono-data">Ctrl + V</strong>
                  <small>{t("items.scanner.vizBadge")}</small>
                </div>
              </div>
            </div>
          )}

          {selected === "barcode" && (
            <div className="tool-viz tool-viz-barcode">
              <div className="tool-viz-bars">
                {[3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 2, 1, 3].map((w, idx) => (
                  <span key={idx} style={{ width: `${w * 2}px` }} />
                ))}
              </div>
              <ArrowRight size={15} strokeWidth={2} color="#F97316" />
              <div className="tool-viz-code-pill">
                <span className="mono-data">34191.79001 01043.510047</span>
                <small>
                  <Check size={11} strokeWidth={2.3} color="#10B981" />
                  {t("items.barcode.vizBadge")}
                </small>
              </div>
            </div>
          )}

          {selected === "dictation" && (
            <div className="tool-viz tool-viz-voice">
              <span className="tool-viz-mic-ring">
                <Mic size={15} strokeWidth={1.9} color="#F97316" />
              </span>
              <div className="tool-viz-wave">
                {[35, 72, 95, 54, 88, 64, 42, 78, 50].map((h, idx) => (
                  <span key={idx} style={{ height: `${h}%` }} />
                ))}
              </div>
              <div className="tool-viz-transcript">
                <span>{t("items.dictation.vizQuote")}</span>
                <span className="demo-typing-caret" />
              </div>
            </div>
          )}

          {selected === "teleprompter" && (
            <div className="tool-viz tool-viz-prompter">
              <div className="tool-viz-prompter-top">
                <span className="mono-data">
                  <Clock size={12} strokeWidth={1.85} color="#F97316" />
                  04:12
                </span>
                <span className="tool-viz-prompter-pill">{t("items.teleprompter.vizBadge")}</span>
              </div>
              <div className="tool-viz-prompter-script">
                <span className="dim">{t("items.teleprompter.vizLine1")}</span>
                <span className="focus">{t("items.teleprompter.vizLine2")}</span>
                <span className="dim">{t("items.teleprompter.vizLine3")}</span>
              </div>
            </div>
          )}

          {selected === "monitor" && (
            <div className="tool-viz tool-viz-monitor">
              <div className="tool-viz-metrics">
                <div className="tool-viz-metric-row">
                  <span className="mono-data">
                    <Cpu size={12} strokeWidth={1.85} color="#F97316" />
                    CPU 24%
                  </span>
                  <div className="tool-viz-bar"><span style={{ width: "24%" }} /></div>
                </div>
                <div className="tool-viz-metric-row">
                  <span className="mono-data">
                    <Activity size={12} strokeWidth={1.85} color="#F97316" />
                    RAM 8.2 / 16 GB
                  </span>
                  <div className="tool-viz-bar"><span style={{ width: "51%" }} /></div>
                </div>
              </div>
              <div className="tool-viz-macros">
                <span className="tool-viz-keycap mono-data">
                  <Zap size={11} strokeWidth={2} color="#F97316" />
                  Ctrl+Alt+R
                </span>
                <span className="tool-viz-zero-badge">{t("items.monitor.vizBadge")}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
