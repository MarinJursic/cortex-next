"use client";

import { AnimatePresence, motion } from "framer-motion";

import type { BrainRegionCallout } from "@/lib/brain-inspection";

type BrainRegionCalloutsProps = {
  callouts: BrainRegionCallout[];
};

export function BrainRegionCallouts({ callouts }: BrainRegionCalloutsProps) {
  return (
    <AnimatePresence initial={false}>
      {callouts.map((callout) => {
        const cardOffsetX = callout.align === "right" ? 0 : -callout.cardWidth;
        const lineEndX = callout.cardX;
        const lineEndY = callout.connectorY;

        return (
          <motion.div
            id={`brain-callout-${callout.key}`}
            key={callout.key}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute inset-0 z-30"
          >
            <svg className="absolute inset-0 h-full w-full overflow-visible">
              <line
                id={`brain-line-${callout.key}`}
                x1={callout.anchorX}
                y1={callout.anchorY}
                x2={lineEndX}
                y2={lineEndY}
                stroke="rgba(15,23,42,0.24)"
                strokeWidth="1"
              />
            </svg>

            <div
              className="absolute border border-slate-200 bg-white/94 px-4 py-3 shadow-[0_18px_50px_rgba(15,23,42,0.08)] backdrop-blur-xl"
              style={{
                width: `${callout.cardWidth}px`,
                left: `${callout.cardX + cardOffsetX}px`,
                top: `${callout.cardY}px`,
                minHeight: `${callout.cardHeight}px`,
              }}
            >
              <div className="flex items-center justify-between gap-4 text-[10px] uppercase tracking-[0.28em] text-slate-400">
                <span>{callout.hemisphere}</span>
                <span style={{ color: activityColor(callout.activationFraction) }}>{callout.activationLabel}</span>
              </div>
              <div className="mt-2 font-[family-name:var(--font-display)] text-[1rem] leading-5 text-slate-950">
                {callout.parcelName}
              </div>
              <div className="mt-2 text-[10px] uppercase tracking-[0.26em] text-slate-500">
                {callout.roleLabel}
              </div>
              <div className="mt-3 h-px bg-slate-200">
                <div
                  className="h-px"
                  style={{
                    width: `${Math.round(callout.activationFraction * 100)}%`,
                    background: activityGradient(),
                  }}
                />
              </div>
              <div className="mt-3 flex items-center justify-between gap-4 text-[10px] uppercase tracking-[0.22em] text-slate-500">
                <span>{callout.systemLabel}</span>
                <span style={{ color: activityColor(callout.activationFraction) }}>
                  {Math.round(callout.activationFraction * 100)}%
                </span>
              </div>
              <p className="mt-2 text-[12px] leading-5 text-slate-600">{callout.roleDescription}</p>
            </div>
          </motion.div>
        );
      })}
    </AnimatePresence>
  );
}

function activityGradient() {
  return "linear-gradient(90deg,#f3f5f8 0%,#fffce9 34%,#fff45d 58%,#ff9529 82%,#ff4d16 100%)";
}

function activityColor(fraction: number) {
  const value = Math.max(0, Math.min(fraction, 1));
  if (value >= 0.82) {
    return "#ff4d16";
  }
  if (value >= 0.58) {
    return "#ff9529";
  }
  if (value >= 0.32) {
    return "#d4ac00";
  }
  return "#94a3b8";
}
