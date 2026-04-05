"use client";

import { AnimatePresence, motion } from "framer-motion";

import type { AnalysisPhase } from "@/lib/store";

type AnalysisFeedbackProps = {
  visible: boolean;
  phase: AnalysisPhase | "resolving";
  statusText: string;
  prompt: string;
  progress: number | null;
  centerX: number | null;
};

const PHASE_LABELS: Record<Exclude<AnalysisPhase, "idle" | "complete" | "error"> | "resolving", string> = {
  connecting: "Securing live stream",
  preparing: "Compiling timed events",
  streaming: "Streaming cortical response",
  resolving: "Resolving cortical profile",
};

const PHASE_DETAILS: Record<Exclude<AnalysisPhase, "idle" | "complete" | "error"> | "resolving", string> = {
  connecting: "Opening a direct channel to the TRIBE inference host.",
  preparing: "Transforming the prompt into aligned events before the first cortical frame arrives.",
  streaming: "Real fsaverage5 activity is now flowing into the surface mesh.",
  resolving: "Holding the final cortical frame and letting the dominant regions settle before the interpretation appears.",
};

export function AnalysisFeedback({
  visible,
  phase,
  statusText,
  prompt,
  progress,
  centerX,
}: AnalysisFeedbackProps) {
  if (phase === "idle" || phase === "complete" || phase === "error") {
    return null;
  }

  const progressValue =
    phase === "streaming" && typeof progress === "number" ? Math.max(0, Math.min(progress, 1)) : null;
  const left = centerX ? `${centerX}px` : "50%";
  const phaseLabel = PHASE_LABELS[phase];
  const phaseDetail = PHASE_DETAILS[phase];
  const showLoadingLines = phase !== "streaming";

  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <motion.div
          key="analysis-feedback"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute bottom-36 z-30 w-[min(92vw,460px)] -translate-x-1/2 px-4 sm:bottom-40"
          style={{ left }}
        >
          <div className="rounded-[28px] border border-slate-200 bg-white/90 px-6 py-5 shadow-[0_22px_70px_rgba(15,23,42,0.08)] backdrop-blur-xl">
            <div className="flex items-start justify-between gap-6">
              <div>
                <div className="text-[10px] uppercase tracking-[0.34em] text-slate-400">
                  {phaseLabel}
                </div>
                <p className="mt-3 text-sm leading-6 text-slate-700">{statusText}</p>
              </div>

              {progressValue !== null ? (
                <div className="shrink-0 text-right">
                  <div className="text-[10px] uppercase tracking-[0.34em] text-slate-400">
                    Frame stream
                  </div>
                  <div className="mt-2 font-[family-name:var(--font-display)] text-[1.85rem] leading-none text-slate-950">
                    {Math.round(progressValue * 100)}%
                  </div>
                </div>
              ) : (
                <div className="mt-1 flex min-w-[6.5rem] flex-col items-end gap-2">
                  {[1, 0.78, 0.56].map((width, index) => (
                    <div
                      key={index}
                      className="relative h-[2px] overflow-hidden rounded-full bg-slate-200"
                      style={{ width: `${width * 100}%` }}
                    >
                      <motion.div
                        className="absolute inset-y-0 w-[45%] bg-[linear-gradient(90deg,rgba(15,23,42,0.02),rgba(15,23,42,0.92),rgba(15,23,42,0.02))]"
                        animate={{ x: ["-55%", "185%"] }}
                        transition={{
                          duration: 1.05,
                          ease: "linear",
                          repeat: Number.POSITIVE_INFINITY,
                          delay: index * 0.12,
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-5 h-[2px] overflow-hidden rounded-full bg-slate-200">
              {progressValue !== null ? (
                <motion.div
                  className="h-full origin-left bg-slate-950"
                  initial={false}
                  animate={{ scaleX: progressValue }}
                  transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                />
              ) : (
                <motion.div
                  className="h-full w-[28%] bg-[linear-gradient(90deg,rgba(15,23,42,0.02),rgba(15,23,42,0.92),rgba(15,23,42,0.02))]"
                  animate={{ x: ["-40%", "260%"] }}
                  transition={{
                    duration: showLoadingLines ? 0.95 : 1.2,
                    ease: "linear",
                    repeat: Number.POSITIVE_INFINITY,
                  }}
                />
              )}
            </div>

            <div className="mt-4 flex items-start justify-between gap-5">
              <p className="max-w-[28rem] text-[11px] uppercase leading-5 tracking-[0.26em] text-slate-400">
                {phaseDetail}
              </p>
              {prompt ? (
                <p className="max-w-[16rem] text-right text-[12px] leading-5 text-slate-500">
                  {prompt}
                </p>
              ) : null}
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
