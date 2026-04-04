"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useDeferredValue, useEffect, useRef, useState, useTransition } from "react";

import BrainScene from "@/components/brain/brain-scene";
import { BrainSplitSwitch } from "@/components/ui/brain-split-switch";
import { LoadingCurtain } from "@/components/ui/loading-curtain";
import { PromptComposer } from "@/components/ui/prompt-composer";
import { ScorePanel } from "@/components/ui/score-panel";
import { openAnalysisStream } from "@/lib/analysis-stream";
import { useCortexStore } from "@/lib/store";

export function CortexApp() {
  const [isPending, startTransition] = useTransition();
  const [brainOpen, setBrainOpen] = useState(false);
  const [viewportWidth, setViewportWidth] = useState<number | null>(null);
  const [brainLoadProgress, setBrainLoadProgress] = useState(0);
  const [brainReady, setBrainReady] = useState(false);
  const [displayLoaderProgress, setDisplayLoaderProgress] = useState(0);
  const [loaderVisible, setLoaderVisible] = useState(true);
  const disconnectRef = useRef<(() => void) | null>(null);
  const loaderDismissQueuedRef = useRef(false);

  const phase = useCortexStore((state) => state.phase);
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
  const showIdleChrome = phase === "idle";
  const showSplitSwitch = phase !== "idle";
  const splitControlCenterX = viewportWidth ? getSceneViewportWidth(viewportWidth, phase) / 2 : null;
  const busy =
    phase === "connecting" ||
    phase === "preparing" ||
    phase === "streaming" ||
    isPending;

  useEffect(() => {
    const syncViewportWidth = () => setViewportWidth(window.innerWidth);
    syncViewportWidth();
    window.addEventListener("resize", syncViewportWidth);

    return () => {
      window.removeEventListener("resize", syncViewportWidth);
      disconnectRef.current?.();
    };
  }, []);

  useEffect(() => {
    if (!loaderVisible) {
      return;
    }

    let frameId = 0;

    const update = () => {
      const targetProgress = brainReady
        ? 1
        : Math.min(Math.max(brainLoadProgress, 0.01), 0.992);

      setDisplayLoaderProgress((previous) => {
        const optimisticTarget = brainReady
          ? 1
          : Math.min(0.94, targetProgress + 0.16 * (1 - targetProgress));
        const delta = targetProgress - previous;
        const maxStep = brainReady ? 0.026 : 0.04;
        const minStep = brainReady ? 0.0028 : 0.0065;
        const easingFactor = brainReady ? 0.18 : 0.22;
        const progressed =
          delta > 0
            ? Math.min(targetProgress, previous + Math.min(maxStep, Math.max(minStep, delta * easingFactor)))
            : previous;
        const next = brainReady
          ? progressed
          : Math.min(optimisticTarget, progressed + 0.0012);

        if (brainReady && next >= 0.999 && !loaderDismissQueuedRef.current) {
          loaderDismissQueuedRef.current = true;
          window.setTimeout(() => setLoaderVisible(false), 400);
          return 1;
        }
        return next;
      });

      frameId = window.requestAnimationFrame(update);
    };

    frameId = window.requestAnimationFrame(update);
    return () => window.cancelAnimationFrame(frameId);
  }, [brainLoadProgress, brainReady, loaderVisible]);

  function handleSubmit(text: string) {
    disconnectRef.current?.();
    disconnectRef.current = null;
    setBrainOpen(false);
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
    setBrainOpen(false);
    reset();
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-white">
      <div className="pointer-events-none absolute inset-0 opacity-90 [background-image:linear-gradient(rgba(15,23,42,0.045)_1px,transparent_1px),linear-gradient(90deg,rgba(15,23,42,0.045)_1px,transparent_1px)] [background-size:78px_78px]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(112,163,215,0.09),transparent_28%)]" />

      <BrainScene
        phase={phase}
        frame={latestFrame}
        isOpen={brainOpen}
        onToggleOpen={() => setBrainOpen((open) => !open)}
        onProgress={setBrainLoadProgress}
        onReady={() => setBrainReady(true)}
      />

      <LoadingCurtain visible={loaderVisible} progress={displayLoaderProgress} />

      <AnimatePresence initial={false}>
        {showIdleChrome ? (
          <motion.header
            key="hero-chrome"
            layout
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -18 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute inset-0 z-30"
          >
            <div className="absolute left-6 top-6 max-w-[520px] sm:left-8 sm:top-8">
              <div className="text-[11px] uppercase tracking-[0.42em] text-slate-500">
                Cortex // TRIBE-v2 Interface
              </div>
              <h1 className="mt-4 font-[family-name:var(--font-display)] text-[clamp(3.3rem,8vw,5.9rem)] leading-[0.92] tracking-[-0.06em] text-slate-950">
                Sentiment
                <br />
                Engine
              </h1>
            </div>

            <div className="absolute right-6 top-6 text-right text-[11px] uppercase tracking-[0.32em] text-slate-400 sm:right-8 sm:top-8">
              <div>Mesh density: high_poly</div>
              <div className="mt-2">Vertex mapping: fsaverage5</div>
              <div className="mt-2">Encoder: llama-3.2 tri-modal</div>
            </div>

            <div className="absolute bottom-8 left-6 max-w-[320px] text-[10px] uppercase leading-5 tracking-[0.34em] text-slate-400 sm:left-8">
              Predicting cortical response from language.
              <br />
              Visual activation is mapped directly onto the fsaverage5 surface.
            </div>

            <div className="absolute bottom-8 right-6 text-[10px] uppercase tracking-[0.34em] text-slate-400 sm:right-8">
              2026 Cortex Lab
            </div>
          </motion.header>
        ) : null}
      </AnimatePresence>

      <PromptComposer
        visible={showComposer}
        busy={busy}
        onSubmit={handleSubmit}
        className="absolute"
      />

      <BrainSplitSwitch
        visible={showSplitSwitch}
        checked={brainOpen}
        onChange={setBrainOpen}
        centerX={splitControlCenterX}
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
    </div>
  );
}

function getSceneViewportWidth(containerWidth: number, phase: string) {
  if (phase !== "complete" && phase !== "error") {
    return containerWidth;
  }

  if (containerWidth < 1100) {
    return containerWidth;
  }

  const panelWidth = Math.min(containerWidth * 0.92, 430);
  const panelRightOffset = containerWidth >= 640 ? 32 : 24;
  return Math.max(containerWidth - (panelWidth + panelRightOffset), containerWidth * 0.5);
}
