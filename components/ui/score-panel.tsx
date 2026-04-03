"use client";

import { motion } from "framer-motion";

import type { AnalysisSummary } from "@/lib/schemas";
import type { AnalysisPhase } from "@/lib/store";

type ScorePanelProps = {
  phase: AnalysisPhase;
  summary: AnalysisSummary | null;
  errorMessage: string | null;
  onReset: () => void;
};

export function ScorePanel({ phase, summary, errorMessage, onReset }: ScorePanelProps) {
  if (phase === "error") {
    return (
      <aside className="border border-slate-200 bg-white/96 p-7 shadow-[0_28px_90px_rgba(15,23,42,0.1)] backdrop-blur-xl">
        <div className="text-[11px] uppercase tracking-[0.38em] text-rose-500">
          Neural stream error
        </div>
        <h2 className="mt-4 font-[family-name:var(--font-display)] text-[2.25rem] leading-[0.94] text-slate-950">
          The decode cycle stopped before completion.
        </h2>
        <p className="mt-4 text-sm leading-6 text-slate-600">
          {errorMessage ??
            "The backend did not return a usable response. Check the FastAPI service and try again."}
        </p>
        <button
          type="button"
          onClick={onReset}
          className="mt-8 inline-flex h-14 items-center justify-center border border-slate-950 bg-slate-950 px-8 text-[11px] uppercase tracking-[0.4em] text-white transition hover:bg-slate-800"
        >
          Reset scene
        </button>
      </aside>
    );
  }

  if (!summary) {
    return null;
  }

  return (
    <aside className="border border-slate-200 bg-white/96 p-7 shadow-[0_28px_90px_rgba(15,23,42,0.1)] backdrop-blur-xl">
      <motion.div
        initial={{ opacity: 0, x: 18 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="text-[11px] uppercase tracking-[0.38em] text-slate-500">
          Neural ROI mapping
        </div>
        <h2 className="mt-5 font-[family-name:var(--font-display)] text-[2.2rem] leading-[0.94] text-slate-950">
          {summary.headline}
        </h2>
        <p className="mt-4 text-sm leading-6 text-slate-600">{summary.narrative}</p>

        <div className="mt-5 text-[10px] uppercase tracking-[0.32em] text-slate-400">
          Provider // {summary.provider}
        </div>

        <div className="mt-8 space-y-6">
          {summary.scores.map((score) => (
            <div key={score.id}>
              <div className="flex items-center justify-between gap-6 text-[12px] uppercase tracking-[0.24em] text-slate-500">
                <span>{score.label}</span>
                <span>{score.value}%</span>
              </div>
              <div className="mt-4 h-px bg-slate-200">
                <div
                  className="h-px bg-slate-950"
                  style={{ width: `${score.value}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 border-t border-slate-200 pt-6">
          <div className="text-[11px] uppercase tracking-[0.32em] text-slate-500">
            Dominant regions
          </div>
          <div className="mt-4 space-y-3">
            {summary.top_regions.map((region) => (
              <div
                key={region.id}
                className="flex items-center justify-between text-[12px] uppercase tracking-[0.22em] text-slate-500"
              >
                <span>{region.label}</span>
                <span>{Math.round(region.intensity * 100)}%</span>
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="mt-8 inline-flex h-14 w-full items-center justify-center border border-slate-950 bg-slate-950 px-8 text-[11px] uppercase tracking-[0.4em] text-white transition hover:bg-slate-800"
        >
          Terminate simulation
        </button>
      </motion.div>
    </aside>
  );
}
