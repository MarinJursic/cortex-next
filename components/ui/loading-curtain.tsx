"use client";

import { AnimatePresence, motion } from "framer-motion";

type LoadingCurtainProps = {
  visible: boolean;
  progress: number;
};

const RADIUS = 44;
const PATH_LENGTH = 100;

export function LoadingCurtain({ visible, progress }: LoadingCurtainProps) {
  const clampedProgress = Math.max(0, Math.min(progress, 1));
  const progressPercent = Math.round(clampedProgress * 100);
  const dashOffset = PATH_LENGTH * (1 - clampedProgress);

  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <motion.div
          key="loading-curtain"
          initial={{ y: 0 }}
          animate={{ y: 0 }}
          exit={{ y: "-105%", transition: { duration: 1.7, ease: [0.22, 1, 0.36, 1] } }}
          className="fixed inset-0 z-[120] bg-white"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.24 } }}
            className="flex h-full items-center justify-center"
          >
            <div className="flex flex-col items-center gap-8">
              <div className="relative flex h-36 w-36 items-center justify-center">
                <svg
                  viewBox="0 0 120 120"
                  className="h-full w-full -rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx="60"
                    cy="60"
                    r={RADIUS}
                    fill="none"
                    stroke="rgba(15, 23, 42, 0.08)"
                    strokeWidth="1.5"
                  />
                  <motion.circle
                    initial={false}
                    cx="60"
                    cy="60"
                    r={RADIUS}
                    pathLength={PATH_LENGTH}
                    fill="none"
                    stroke="rgba(15, 23, 42, 0.88)"
                    strokeWidth="2.1"
                    strokeLinecap={clampedProgress >= 0.999 ? "butt" : "round"}
                    strokeDasharray={`${PATH_LENGTH} ${PATH_LENGTH}`}
                    animate={{ strokeDashoffset: dashOffset }}
                    transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
                  />
                </svg>

                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <div className="font-[family-name:var(--font-display)] text-3xl tracking-[-0.05em] text-slate-950">
                    {progressPercent}
                    <span className="ml-1 text-base text-slate-400">%</span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
