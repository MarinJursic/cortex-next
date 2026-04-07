"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

import type { AnalysisPhase } from "@/lib/store";

type AnalysisFeedbackProps = {
  visible: boolean;
  phase: AnalysisPhase | "resolving";
  statusText: string;
  prompt: string;
  progress: number | null;
  centerX: number | null;
};

/**
 * Ordered pipeline stages. Each phase maps onto a portion of the unified
 * progress bar so the user sees one continuous loading experience from
 * 0% → 100% instead of separate disjoint loaders.
 *
 *   connecting  →  0% – 8%
 *   preparing   →  8% – 55%
 *   streaming   → 55% – 92%    (real frame progress drives this range)
 *   resolving   → 92% – 100%
 */

const STAGE_CONFIG: Record<
  Exclude<AnalysisPhase, "idle" | "complete" | "error"> | "resolving",
  { label: string; detail: string; rangeStart: number; rangeEnd: number }
> = {
  connecting: {
    label: "Connecting",
    detail: "Opening a direct channel to the TRIBE inference host.",
    rangeStart: 0,
    rangeEnd: 0.08,
  },
  preparing: {
    label: "Preparing events",
    detail:
      "Transforming the prompt into timed stimulus events. This can take a moment on cold starts.",
    rangeStart: 0.08,
    rangeEnd: 0.55,
  },
  streaming: {
    label: "Streaming cortical response",
    detail:
      "Real fsaverage5 activity is now flowing frame-by-frame into the surface mesh.",
    rangeStart: 0.55,
    rangeEnd: 0.92,
  },
  resolving: {
    label: "Resolving results",
    detail:
      "Letting the dominant cortical regions settle before the interpretation appears.",
    rangeStart: 0.92,
    rangeEnd: 1.0,
  },
};

const PHASE_ORDER: Array<keyof typeof STAGE_CONFIG> = [
  "connecting",
  "preparing",
  "streaming",
  "resolving",
];

const PREPARING_MESSAGES = [
  "Transforming the prompt into timed stimulus events. This can take a moment on cold starts.",
  "Warming the TRIBE encoder and extracting cortical features.",
  "Still decoding the prompt into timed brain-response segments.",
];

export function AnalysisFeedback({
  visible,
  phase,
  statusText,
  prompt,
  progress,
  centerX,
}: AnalysisFeedbackProps) {
  const [displayProgress, setDisplayProgress] = useState(0);
  const [preparingTick, setPreparingTick] = useState(0);
  const rafId = useRef(0);
  const lastTimestamp = useRef(0);

  // All hooks must be called unconditionally before any early returns.

  useEffect(() => {
    if (!visible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDisplayProgress(0);
      return;
    }
    if (phase === "idle" || phase === "complete" || phase === "error") {
      return;
    }

    const tick = () => {
      const now = performance.now();
      const delta = lastTimestamp.current
        ? (now - lastTimestamp.current) / 1000
        : 0.016;
      lastTimestamp.current = now;

      setDisplayProgress((prev) => {
        const stg =
          STAGE_CONFIG[phase as keyof typeof STAGE_CONFIG];
        if (!stg) return prev;

        let target: number;
        if (phase === "streaming" && typeof progress === "number") {
          const fp = Math.max(0, Math.min(progress, 1));
          target = stg.rangeStart + fp * (stg.rangeEnd - stg.rangeStart);
        } else if (phase === "resolving") {
          target = stg.rangeEnd;
        } else if (phase === "preparing") {
          // Slow crawl within the preparing range to show activity.
          const maxPreparing =
            stg.rangeStart + (stg.rangeEnd - stg.rangeStart) * 0.82;
          const crawlStep = delta * 0.018;
          target = Math.min(
            maxPreparing,
            Math.max(prev, stg.rangeStart) + crawlStep,
          );
        } else {
          target = stg.rangeEnd;
        }

        // Smooth interpolation — never goes backwards.
        const diff = target - prev;
        if (diff <= 0) return prev;
        const step = Math.min(diff, Math.max(0.002, diff * 0.12));
        return Math.min(prev + step, 1);
      });

      rafId.current = requestAnimationFrame(tick);
    };

    rafId.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId.current);
  }, [visible, phase, progress]);

  useEffect(() => {
    if (phase !== "preparing") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreparingTick(0);
      return;
    }
    const id = setInterval(() => {
      setPreparingTick((t) => t + 1);
    }, 6000);
    return () => clearInterval(id);
  }, [phase]);

  // Early return AFTER all hooks.
  if (
    phase === "idle" ||
    phase === "complete" ||
    phase === "error"
  ) {
    return null;
  }

  const stage = STAGE_CONFIG[phase];
  const left = centerX ? `${centerX}px` : "50%";
  const displayPercent = Math.round(
    Math.max(0, Math.min(displayProgress, 1)) * 100,
  );
  const detailText =
    phase === "preparing"
      ? PREPARING_MESSAGES[preparingTick % PREPARING_MESSAGES.length]
      : stage.detail;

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
          {/* Outer container with subtle breathing pulse so it never looks static */}
          <motion.div
            className="relative overflow-hidden rounded-[28px] border border-slate-200 bg-white/90 px-6 py-5 shadow-[0_22px_70px_rgba(15,23,42,0.08)] backdrop-blur-xl"
            animate={{
              boxShadow: [
                "0 22px 70px rgba(15,23,42,0.06)",
                "0 22px 70px rgba(15,23,42,0.13)",
                "0 22px 70px rgba(15,23,42,0.06)",
              ],
            }}
            transition={{
              duration: 2.4,
              ease: "easeInOut",
              repeat: Infinity,
            }}
          >
            {/* Shimmer sweep across the whole card — always moving */}
            <motion.div
              className="pointer-events-none absolute inset-0 z-0"
              style={{
                background:
                  "linear-gradient(105deg, transparent 38%, rgba(15,23,42,0.035) 48%, transparent 58%)",
                backgroundSize: "200% 100%",
              }}
              animate={{ backgroundPosition: ["-100% 0%", "200% 0%"] }}
              transition={{
                duration: 2.2,
                ease: "linear",
                repeat: Infinity,
              }}
            />

            <div className="relative z-10">
              <div className="flex items-start justify-between gap-6">
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] uppercase tracking-[0.34em] text-slate-400">
                    {stage.label}
                  </div>
                  <p className="mt-3 text-sm leading-6 text-slate-700">
                    {statusText}
                  </p>
                </div>

                <div className="shrink-0 text-right">
                  <div className="text-[10px] uppercase tracking-[0.34em] text-slate-400">
                    Progress
                  </div>
                  {/* Pulsating percentage number */}
                  <motion.div
                    className="mt-2 font-[family-name:var(--font-display)] text-[1.85rem] leading-none text-slate-950"
                    animate={{ opacity: [1, 0.55, 1] }}
                    transition={{
                      duration: 1.8,
                      ease: "easeInOut",
                      repeat: Infinity,
                    }}
                  >
                    {displayPercent}
                    <span className="ml-1 text-base text-slate-400">%</span>
                  </motion.div>
                </div>
              </div>

              {/* Progress bar with moving shimmer overlay */}
              <div className="relative mt-5 h-[2px] overflow-hidden rounded-full bg-slate-200">
                <motion.div
                  className="h-full origin-left bg-slate-950"
                  initial={false}
                  animate={{ scaleX: displayProgress }}
                  transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                />
                {/* Continuous shimmer over the filled area of the bar */}
                <motion.div
                  className="absolute inset-y-0 left-0 w-[30%]"
                  style={{
                    background:
                      "linear-gradient(90deg, transparent, rgba(255,255,255,0.45), transparent)",
                  }}
                  animate={{ x: ["-100%", "440%"] }}
                  transition={{
                    duration: 1.4,
                    ease: "linear",
                    repeat: Infinity,
                  }}
                />
              </div>

              {/* Phase dots with active dot pulsing */}
              <div className="mt-4 flex items-center gap-1.5">
                {PHASE_ORDER.map((stageKey) => {
                  const isActive = stageKey === phase;
                  const isPast =
                    PHASE_ORDER.indexOf(stageKey) <
                    PHASE_ORDER.indexOf(
                      phase as keyof typeof STAGE_CONFIG,
                    );
                  return (
                    <div key={stageKey} className="flex items-center gap-1.5">
                      {isActive ? (
                        <motion.div
                          className="h-1.5 w-1.5 rounded-full bg-slate-600"
                          animate={{
                            scale: [1, 1.5, 1],
                            opacity: [1, 0.5, 1],
                          }}
                          transition={{
                            duration: 1.4,
                            ease: "easeInOut",
                            repeat: Infinity,
                          }}
                        />
                      ) : (
                        <div
                          className={`h-1.5 w-1.5 rounded-full transition-colors duration-300 ${
                            isPast ? "bg-slate-950" : "bg-slate-200"
                          }`}
                        />
                      )}
                      {isActive ? (
                        <span className="text-[9px] uppercase tracking-[0.3em] text-slate-500">
                          {STAGE_CONFIG[stageKey].label}
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex items-start justify-between gap-5">
                <p className="max-w-[28rem] text-[11px] uppercase leading-5 tracking-[0.26em] text-slate-400">
                  {detailText}
                </p>
                {prompt ? (
                  <p className="max-w-[16rem] text-right text-[12px] leading-5 text-slate-500">
                    {prompt}
                  </p>
                ) : null}
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
