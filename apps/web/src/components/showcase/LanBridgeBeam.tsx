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

export function LanBridgeBeam({
  badgeLabel,
  activeAct,
}: {
  badgeLabel: string;
  activeAct: ShowcaseActIndex;
}) {
  // Act 1 (index 0): Phone -> PC | Act 2 (index 1): PC -> Phone
  // Act 3 (index 2): Bidirectional PC <-> Phone | Act 4 (index 3): Phone -> PC
  const isPcToPhone = activeAct === 1;
  const isBidirectional = activeAct === 2;

  return (
    <div className="stage-bridge" aria-hidden>
      {/* Desktop Horizontal Beam (>= 1024px) */}
      <div className="stage-bridge-horizontal">
        <div className="stage-beam-track">
          <span className="stage-beam-pulse stage-beam-pulse-rtl" data-beam-pulse-rtl />
          <span className="stage-beam-pulse stage-beam-pulse-ltr" data-beam-pulse-ltr />
        </div>
        <div className="stage-bridge-pill" data-beam-badge>
          <span className="stage-bridge-dir">
            {isBidirectional ? (
              <ArrowLeftRight size={12} strokeWidth={2.2} color="#F97316" />
            ) : isPcToPhone ? (
              <ChevronRight size={12} strokeWidth={2.2} color="#F97316" />
            ) : (
              <ChevronLeft size={12} strokeWidth={2.2} color="#F97316" />
            )}
          </span>
          <span className="status-led" />
          <span className="mono-data">{badgeLabel}</span>
        </div>
      </div>

      {/* Mobile / Tablet Compact Vertical Beam (< 1024px) */}
      <div className="stage-bridge-vertical">
        <div className="stage-beam-track-v">
          <span className="stage-beam-pulse-v stage-beam-pulse-v-up" data-beam-pulse-v-up />
          <span className="stage-beam-pulse-v stage-beam-pulse-v-down" data-beam-pulse-v-down />
        </div>
        <div className="stage-bridge-pill">
          <span className="stage-bridge-dir">
            {isBidirectional ? (
              <ArrowUpDown size={12} strokeWidth={2.2} color="#F97316" />
            ) : isPcToPhone ? (
              <ChevronDown size={12} strokeWidth={2.2} color="#F97316" />
            ) : (
              <ChevronUp size={12} strokeWidth={2.2} color="#F97316" />
            )}
          </span>
          <span className="status-led" />
          <span className="mono-data">{badgeLabel}</span>
        </div>
      </div>
    </div>
  );
}
