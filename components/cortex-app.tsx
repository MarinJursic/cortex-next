"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useDeferredValue, useEffect, useRef, useState, useTransition } from "react";

import BrainScene from "@/components/brain/brain-scene";
import { AnalysisFeedback } from "@/components/ui/analysis-feedback";
import { BrainLegend } from "@/components/ui/brain-legend";
import { BrainHoverTooltip } from "@/components/ui/brain-hover-tooltip";
import { BrainRegionCallouts } from "@/components/ui/brain-region-callouts";
import { BrainSplitSwitch } from "@/components/ui/brain-split-switch";
import { LoadingCurtain } from "@/components/ui/loading-curtain";
import { PromptComposer, type PromptComposerSubmission } from "@/components/ui/prompt-composer";
import { ReplayTimeline } from "@/components/ui/replay-timeline";
import { ScorePanel } from "@/components/ui/score-panel";
import type { BrainRegionCallout } from "@/lib/brain-inspection";
import { buildExampleLibrary } from "@/lib/example-library";
import { fetchEmotionAnalysis, fetchFixtures } from "@/lib/api";
import { openAnalysisStream } from "@/lib/analysis-stream";
import type { EmotionAnalysis, FixtureItem, FrameEvent } from "@/lib/schemas";
import { useCortexStore } from "@/lib/store";

export function CortexApp() {
  const [isPending, startTransition] = useTransition();
  const [brainOpen, setBrainOpen] = useState(false);
  const [regionLabelsEnabled, setRegionLabelsEnabled] = useState(true);
  const [viewportWidth, setViewportWidth] = useState<number | null>(null);
  const [brainLoadProgress, setBrainLoadProgress] = useState(0);
  const [brainReady, setBrainReady] = useState(false);
  const [displayLoaderProgress, setDisplayLoaderProgress] = useState(0);
  const [loaderVisible, setLoaderVisible] = useState(true);
  const [resultsVisible, setResultsVisible] = useState(false);
  const [callouts, setCallouts] = useState<BrainRegionCallout[]>([]);
  const [fixtures, setFixtures] = useState<FixtureItem[]>([]);
  const [fixturesLoading, setFixturesLoading] = useState(false);
  const [fixturesError, setFixturesError] = useState<string | null>(null);
  const [timelinePreviewFrame, setTimelinePreviewFrame] = useState<FrameEvent | null>(null);
  const [emotionAnalysis, setEmotionAnalysis] = useState<EmotionAnalysis | null>(null);
  const [emotionAnalysisLoading, setEmotionAnalysisLoading] = useState(false);
  const [emotionAnalysisError, setEmotionAnalysisError] = useState<string | null>(null);
  const disconnectRef = useRef<(() => void) | null>(null);
  const loaderDismissQueuedRef = useRef(false);
  const emotionAnalysisRequestRef = useRef(0);

  const phase = useCortexStore((state) => state.phase);
  const latestFrame = useCortexStore((state) => state.latestFrame);
  const summary = useCortexStore((state) => state.summary);
  const errorMessage = useCortexStore((state) => state.errorMessage);
  const statusText = useCortexStore((state) => state.statusText);
  const currentPrompt = useCortexStore((state) => state.currentPrompt);
  const begin = useCortexStore((state) => state.begin);
  const applyEvent = useCortexStore((state) => state.applyEvent);
  const fail = useCortexStore((state) => state.fail);
  const setHoverInfo = useCortexStore((state) => state.setHoverInfo);
  const reset = useCortexStore((state) => state.reset);

  const deferredSummary = useDeferredValue(summary);
  const showComposer = phase === "idle";
  const showPanel = phase === "error" || (phase === "complete" && resultsVisible);
  const showIdleChrome = phase === "idle";
  const showSplitSwitch = phase === "complete" && resultsVisible;
  const sceneViewportWidth = viewportWidth ? getSceneViewportWidth(viewportWidth, showPanel) : null;
  const splitControlCenterX = sceneViewportWidth ? sceneViewportWidth / 2 : null;
  const busy =
    phase === "connecting" ||
    phase === "preparing" ||
    phase === "streaming" ||
    isPending;
  const isResolvingResults = phase === "complete" && !!summary && !resultsVisible;
  const showFeedback = (busy || isResolvingResults) && !showPanel;
  const feedbackPhase = isResolvingResults ? "resolving" : phase;
  const feedbackStatusText = isResolvingResults
    ? "Holding the final cortical frame while the strongest regions settle into view."
    : statusText;
  const feedbackProgress = isResolvingResults ? null : latestFrame?.progress ?? null;
  const inspectionEnabled = showPanel && regionLabelsEnabled;
  const exampleLibrary = buildExampleLibrary(fixtures);
  const sceneFrame = timelinePreviewFrame ?? latestFrame;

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

  useEffect(() => {
    if (phase === "complete" && summary) {
      const timeoutId = window.setTimeout(() => {
        setResultsVisible(true);
      }, 1150);
      return () => window.clearTimeout(timeoutId);
    }
  }, [phase, summary]);

  useEffect(() => {
    if (!inspectionEnabled) {
      setHoverInfo(null);
    }
  }, [inspectionEnabled, setHoverInfo]);

  useEffect(() => {
    let cancelled = false;

    async function loadFixtures() {
      setFixturesLoading(true);
      setFixturesError(null);
      try {
        const payload = await fetchFixtures();
        if (cancelled) {
          return;
        }
        setFixtures(payload.fixtures);
      } catch (error) {
        if (cancelled) {
          return;
        }
        setFixturesError(
          error instanceof Error ? error.message : "Failed to load the example library.",
        );
      } finally {
        if (!cancelled) {
          setFixturesLoading(false);
        }
      }
    }

    void loadFixtures();

    return () => {
      cancelled = true;
    };
  }, []);

  async function reloadFixtures() {
    setFixturesLoading(true);
    setFixturesError(null);
    try {
      const payload = await fetchFixtures();
      setFixtures(payload.fixtures);
    } catch (error) {
      setFixturesError(
        error instanceof Error ? error.message : "Failed to load the example library.",
      );
    } finally {
      setFixturesLoading(false);
    }
  }

  function handleSubmit(submission: PromptComposerSubmission) {
    disconnectRef.current?.();
    disconnectRef.current = null;
    setBrainOpen(false);
    setResultsVisible(false);
    setTimelinePreviewFrame(null);
    setEmotionAnalysis(null);
    setEmotionAnalysisError(null);
    const emotionAnalysisUrl = submission.emotionAnalysisUrl;
    setEmotionAnalysisLoading(Boolean(emotionAnalysisUrl));
    const emotionAnalysisRequestId = emotionAnalysisRequestRef.current + 1;
    emotionAnalysisRequestRef.current = emotionAnalysisRequestId;
    begin(submission.displayLabel, submission.replayMeta);

    if (emotionAnalysisUrl) {
      void (async () => {
        try {
          const analysis = await fetchEmotionAnalysis(emotionAnalysisUrl);
          if (emotionAnalysisRequestRef.current === emotionAnalysisRequestId) {
            setEmotionAnalysis(analysis);
          }
        } catch (error) {
          if (emotionAnalysisRequestRef.current === emotionAnalysisRequestId) {
            setEmotionAnalysisError(
              error instanceof Error ? error.message : "Failed to load the emotion analysis.",
            );
          }
        } finally {
          if (emotionAnalysisRequestRef.current === emotionAnalysisRequestId) {
            setEmotionAnalysisLoading(false);
          }
        }
      })();
    }

    startTransition(() => {
      void (async () => {
        try {
          const disconnect = await openAnalysisStream(
            submission.request,
            {
              onEvent: applyEvent,
              onError: (error) => fail(error.message),
            },
          );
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
    setResultsVisible(false);
    setTimelinePreviewFrame(null);
    setEmotionAnalysis(null);
    setEmotionAnalysisError(null);
    setEmotionAnalysisLoading(false);
    emotionAnalysisRequestRef.current += 1;
    reset();
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-white">
      <div className="pointer-events-none absolute inset-0 opacity-90 [background-image:linear-gradient(rgba(15,23,42,0.045)_1px,transparent_1px),linear-gradient(90deg,rgba(15,23,42,0.045)_1px,transparent_1px)] [background-size:78px_78px]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(112,163,215,0.09),transparent_28%)]" />

      <BrainScene
        phase={phase}
        frame={sceneFrame}
        isOpen={brainOpen}
        panelVisible={showPanel}
        inspectEnabled={inspectionEnabled}
        onProgress={setBrainLoadProgress}
        onReady={() => setBrainReady(true)}
        onHoverChange={inspectionEnabled ? setHoverInfo : undefined}
        calloutRegions={showPanel ? deferredSummary?.top_regions ?? [] : []}
        onCalloutsChange={setCallouts}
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
              Mapping cortical response patterns from curated stimuli.
              <br />
              Text, audio, and video inputs are mapped directly onto the fsaverage5 surface.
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
        examples={exampleLibrary}
        captureStatusLoading={fixturesLoading}
        captureStatusError={fixturesError}
        onSubmit={handleSubmit}
        onRetryCaptureStatus={() => {
          void reloadFixtures();
        }}
        className="absolute"
      />

      <AnalysisFeedback
        visible={showFeedback}
        phase={feedbackPhase}
        statusText={feedbackStatusText}
        prompt={currentPrompt}
        progress={feedbackProgress}
        centerX={splitControlCenterX}
      />

      <BrainSplitSwitch
        visible={showSplitSwitch}
        checked={brainOpen}
        onChange={setBrainOpen}
        tooltipsChecked={regionLabelsEnabled}
        onTooltipsChange={setRegionLabelsEnabled}
        centerX={splitControlCenterX}
      />

      <ReplayTimeline
        visible={showPanel && phase === "complete"}
        centerX={splitControlCenterX}
        onPreviewFrame={setTimelinePreviewFrame}
      />

      <BrainLegend
        phase={phase}
      />
      {inspectionEnabled ? <BrainRegionCallouts callouts={callouts} /> : null}
      {inspectionEnabled ? <BrainHoverTooltip /> : null}

      <AnimatePresence initial={false}>
        {showPanel ? (
          <motion.div
            key="results"
            initial={{ opacity: 0, x: 36 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 28 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-y-6 right-6 z-30 flex w-[min(92vw,430px)] items-center justify-end sm:right-8"
          >
            <ScorePanel
              phase={phase}
              summary={deferredSummary}
              emotionAnalysis={emotionAnalysis}
              emotionAnalysisLoading={emotionAnalysisLoading}
              emotionAnalysisError={emotionAnalysisError}
              errorMessage={errorMessage}
              onReset={handleReset}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function getSceneViewportWidth(containerWidth: number, panelVisible: boolean) {
  if (!panelVisible) {
    return containerWidth;
  }

  if (containerWidth < 1100) {
    return containerWidth;
  }

  const panelWidth = Math.min(containerWidth * 0.92, 430);
  const panelRightOffset = containerWidth >= 640 ? 32 : 24;
  return Math.max(containerWidth - (panelWidth + panelRightOffset), containerWidth * 0.5);
}
