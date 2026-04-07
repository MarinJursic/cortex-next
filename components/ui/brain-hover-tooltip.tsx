"use client";

import { motion, AnimatePresence } from "framer-motion";

import type { BrainHoverInfo } from "@/lib/brain-inspection";

type BrainHoverTooltipProps = {
  hoverInfo: BrainHoverInfo | null;
};

export function BrainHoverTooltip({ hoverInfo }: BrainHoverTooltipProps) {
  return (
    <AnimatePresence initial={false}>
      {hoverInfo ? (
        <motion.div
          id="brain-hover-tooltip"
          key={`${hoverInfo.hemisphere}-${hoverInfo.parcelName}`}
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.98 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute z-40 w-[min(86vw,320px)]"
          style={{
            left: `${hoverInfo.clientX + 18}px`,
            top: `${Math.max(18, hoverInfo.clientY - 20)}px`,
          }}
        >
          <div className="rounded-[24px] border border-slate-200 bg-white/96 px-5 py-4 shadow-[0_20px_60px_rgba(15,23,42,0.12)] backdrop-blur-xl">
            <div className="flex items-center justify-between gap-4 text-[10px] uppercase tracking-[0.3em] text-slate-400">
              <span>{hoverInfo.hemisphere}</span>
              <span>{hoverInfo.activationLabel}</span>
            </div>
            <div className="mt-3 font-[family-name:var(--font-display)] text-[1.1rem] leading-5 text-slate-950">
              {hoverInfo.parcelName}
            </div>
            <div className="mt-2 text-[11px] uppercase tracking-[0.24em] text-slate-500">
              {hoverInfo.roleLabel}
            </div>
            <div className="mt-3 h-px bg-slate-200">
              <div
                className="h-px bg-slate-950"
                style={{ width: `${Math.round(hoverInfo.activationFraction * 100)}%` }}
              />
            </div>
            <div className="mt-3 flex items-center justify-between gap-4 text-[11px] uppercase tracking-[0.22em] text-slate-500">
              <span>{hoverInfo.systemLabel}</span>
              <span>{Math.round(hoverInfo.activationFraction * 100)}%</span>
            </div>
            <p className="mt-2 text-[12px] leading-5 text-slate-600">
              {hoverInfo.roleDescription}
            </p>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
