"use client";

import { useCortexStore } from "@/lib/store";

export function BrainHoverTooltip() {
  const hoverInfo = useCortexStore((state) => state.hoverInfo);
  if (!hoverInfo) {
    return null;
  }

  const activationPercent = Math.round(hoverInfo.activationFraction * 100);

  return (
    <div
      id="brain-hover-tooltip"
      className="pointer-events-none absolute z-40 w-[min(86vw,320px)] will-change-transform"
      style={{
        left: 0,
        top: 0,
        transform: `translate3d(${hoverInfo.clientX + 18}px, ${Math.max(18, hoverInfo.clientY - 20)}px, 0)`,
        contain: "layout paint style",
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
            style={{ width: `${activationPercent}%` }}
          />
        </div>
        <div className="mt-3 flex items-center justify-between gap-4 text-[11px] uppercase tracking-[0.22em] text-slate-500">
          <span>{hoverInfo.systemLabel}</span>
          <span>{activationPercent}%</span>
        </div>
        <p className="mt-2 text-[12px] leading-5 text-slate-600">
          {hoverInfo.roleDescription}
        </p>
      </div>
    </div>
  );
}
