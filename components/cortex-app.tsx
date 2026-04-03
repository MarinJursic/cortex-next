"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useDeferredValue, useEffect, useRef, useTransition } from "react";

import BrainScene from "@/components/brain/brain-scene";
import { PromptComposer } from "@/components/ui/prompt-composer";
import { ScorePanel } from "@/components/ui/score-panel";
import { openAnalysisStream } from "@/lib/analysis-stream";
import { useCortexStore } from "@/lib/store";

const phaseCopy = {
  idle: "Awaiting stimulus",
  connecting: "Opening neural channel",
  preparing: "Preparing timed events",
  streaming: "Decoding cortical response",
  complete: "Neural profile resolved",
  error: "Analysis interrupted",
} as const;

export function CortexApp() {
  const [isPending, startTransition] = useTransition();
  const disconnectRef = useRef<(() => void) | null>(null);

  const phase = useCortexStore((state) => state.phase);
  const statusText = useCortexStore((state) => state.statusText);
  const provider = useCortexStore((state) => state.provider);
  const latestFrame = useCortexStore((state) => state.latestFrame);
  const summary = useCortexStore((state) => state.summary);
  const errorMessage = useCortexStore((state) => state.errorMessage);
  const begin = useCortexStore((state) => state.begin);
  const applyEvent = useCortexStore((state) => state.applyEvent);
  const fail = useCortexStore((state) => state.fail);
  const reset = useCortexStore((state) => state.reset);

  const deferredSummary = useDeferredValue(summary);
  const showComposer = phase === "idle";
  const showPanel = phase === "complete" || phase === "error";
  const busy =
    phase === "connecting" ||
    phase === "preparing" ||
    phase === "streaming" ||
    isPending;

  useEffect(() => {
    return () => {
      disconnectRef.current?.();
    };
  }, []);

  function handleSubmit(text: string) {
    disconnectRef.current?.();
    disconnectRef.current = null;
    begin(text);

    startTransition(() => {
      void (async () => {
        try {
          const disconnect = await openAnalysisStream(text, {
            onEvent: applyEvent,
            onError: (error) => fail(error.message),
          });
          disconnectRef.current = disconnect;
        } catch (error) {
          fail(error instanceof Error ? error.message : "Failed to open the analysis stream.");
        }
      })();
    });
  }

  function handleReset() {
    disconnectRef.current?.();
    disconnectRef.current = null;
    reset();
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-white">
      <div className="pointer-events-none absolute inset-0 opacity-90 [background-image:linear-gradient(rgba(15,23,42,0.045)_1px,transparent_1px),linear-gradient(90deg,rgba(15,23,42,0.045)_1px,transparent_1px)] [background-size:78px_78px]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(112,163,215,0.09),transparent_28%)]" />

      <BrainScene phase={phase} frame={latestFrame} />

      <motion.header
        layout
        className="pointer-events-none absolute left-6 top-6 z-30 max-w-[520px] sm:left-8 sm:top-8"
      >
        <div className="text-[11px] uppercase tracking-[0.42em] text-slate-500">
          Cortex // TRIBE-v2 Interface
        </div>
        <h1 className="mt-4 font-[family-name:var(--font-display)] text-[clamp(3.3rem,8vw,5.9rem)] leading-[0.92] tracking-[-0.06em] text-slate-950">
          Sentiment Engine
        </h1>
      </motion.header>

      <div className="pointer-events-none absolute right-6 top-6 z-30 text-right text-[11px] uppercase tracking-[0.32em] text-slate-400 sm:right-8 sm:top-8">
        <div>Mesh density: high_poly</div>
        <div className="mt-2">Vertex mapping: fsaverage5</div>
        <div className="mt-2">Encoder: llama-3.2 tri-modal</div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-38 z-20 flex justify-center px-4">
        <div className="rounded-full border border-slate-200 bg-white/78 px-4 py-2 text-[11px] uppercase tracking-[0.32em] text-slate-500 shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
          {phaseCopy[phase]}
        </div>
      </div>

      {phase !== "idle" ? (
        <div className="pointer-events-none absolute inset-x-0 top-50 z-20 flex justify-center px-4 text-center text-[11px] uppercase tracking-[0.18em] text-slate-400">
          {statusText}
        </div>
      ) : null}

      <PromptComposer
        visible={showComposer}
        busy={busy}
        onSubmit={handleSubmit}
        className="absolute"
      />

      <AnimatePresence initial={false}>
        {showPanel ? (
          <motion.div
            key="results"
            initial={{ opacity: 0, x: 36 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 28 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="absolute right-6 top-1/2 z-30 w-[min(92vw,430px)] -translate-y-1/2 sm:right-8"
          >
            <ScorePanel
              phase={phase}
              summary={deferredSummary}
              errorMessage={errorMessage}
              onReset={handleReset}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="pointer-events-none absolute bottom-8 left-6 z-20 max-w-[320px] text-[10px] uppercase leading-5 tracking-[0.34em] text-slate-400 sm:left-8">
        Predicting cortical response from language.
        <br />
        Visual activation is mapped directly onto the fsaverage5 surface.
      </div>

      <div className="pointer-events-none absolute bottom-8 right-6 z-20 text-[10px] uppercase tracking-[0.34em] text-slate-400 sm:right-8">
        {provider ? `${provider} // ` : null}2026 Cortex Lab
      </div>
    </div>
  );
}
