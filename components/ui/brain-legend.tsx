"use client";

import type { AnalysisPhase } from "@/lib/store";

type BrainLegendProps = {
  phase: AnalysisPhase;
};

export function BrainLegend({ phase }: BrainLegendProps) {
  if (phase === "idle" || phase === "error") {
    return null;
  }

  return (
    <aside className="pointer-events-none absolute left-6 top-6 z-30 flex items-start gap-3 sm:left-8 sm:top-8">
      <div className="flex h-36 w-3 overflow-hidden border border-slate-300 bg-[linear-gradient(180deg,#ff4d16_0%,#ff9529_18%,#fff45d_48%,#fffce9_72%,#f3f5f8_100%)] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]" />
      <div className="flex h-36 flex-col justify-between text-[10px] uppercase tracking-[0.28em] text-slate-500">
        <span>100%</span>
        <span>0%</span>
      </div>
    </aside>
  );
}
