"use client";

import {
  ArrowLeftRight,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
} from "lucide-react";
import type { ShowcaseActIndex } from "./showcase-data";

export type BridgeDirection = "idle" | "rtl" | "ltr";

export function LanBridgeBeam({
  badgeLabel,
  activeAct,
  signalDir,
  signalKey,
}: {
  badgeLabel: string;
  activeAct: ShowcaseActIndex;
  signalDir: BridgeDirection;
  signalKey: number;
}) {
  // Act 1 (index 0): Phone -> PC | Act 2 (index 1): PC -> Phone
  // Act 3 (index 2): Bidirectional PC <-> Phone | Act 4 (index 3): Phone -> PC
  const isPcToPhone = activeAct === 1;
  const isBidirectional = activeAct === 2;

  return (
    <div className="stage-bridge" aria-hidden="true">
      {/* Desktop Horizontal Hairline Bridge (>= 1024px) */}
      <div className="stage-bridge-horizontal">
        <div className="stage-beam-track">
          {signalDir !== "idle" && (
            <span
              key={`h-${signalDir}-${signalKey}`}
              className={`stage-beam-pulse stage-beam-pulse-${signalDir}`}
            />
          )}
        </div>
        <div className="stage-bridge-pill">
          <span className="stage-bridge-dir">
            {isBidirectional ? (
              <ArrowLeftRight size={12} strokeWidth={2} />
            ) : isPcToPhone ? (
              <ChevronRight size={12} strokeWidth={2} />
            ) : (
              <ChevronLeft size={12} strokeWidth={2} />
            )}
          </span>
          <span className="status-led" />
          <span className="mono-data">{badgeLabel}</span>
        </div>
      </div>

      {/* Mobile / Tablet Compact Vertical Hairline Bridge (< 1024px) */}
      <div className="stage-bridge-vertical">
        <div className="stage-beam-track-v">
          {signalDir !== "idle" && (
            <span
              key={`v-${signalDir}-${signalKey}`}
              className={`stage-beam-pulse-v stage-beam-pulse-v-${signalDir === "ltr" ? "down" : "up"}`}
            />
          )}
        </div>
        <div className="stage-bridge-pill">
          <span className="stage-bridge-dir">
            {isBidirectional ? (
              <ArrowUpDown size={12} strokeWidth={2} />
            ) : isPcToPhone ? (
              <ChevronDown size={12} strokeWidth={2} />
            ) : (
              <ChevronUp size={12} strokeWidth={2} />
            )}
          </span>
          <span className="status-led" />
          <span className="mono-data">{badgeLabel}</span>
        </div>
      </div>
    </div>
  );
}
