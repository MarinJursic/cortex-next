"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FormEvent, useState } from "react";

import { ExampleLibraryModal } from "@/components/ui/example-library-modal";
import type { ExampleLibraryEntry } from "@/lib/example-library";
import type { AnalysisSessionRequest } from "@/lib/api";
import type { ReplayMeta } from "@/lib/store";

export type PromptComposerSubmission = {
  request: AnalysisSessionRequest;
  displayLabel: string;
  replayMeta: Partial<ReplayMeta>;
  emotionAnalysisUrl: string | null;
};

type PromptComposerProps = {
  visible: boolean;
  busy: boolean;
  examples: ExampleLibraryEntry[];
  captureStatusLoading: boolean;
  captureStatusError: string | null;
  onSubmit: (submission: PromptComposerSubmission) => void;
  onRetryCaptureStatus: () => void;
  className?: string;
};

export function PromptComposer({
  visible,
  busy,
  examples,
  captureStatusLoading,
  captureStatusError,
  onSubmit,
  onRetryCaptureStatus,
  className,
}: PromptComposerProps) {
  const [selectedExampleId, setSelectedExampleId] = useState<string | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);

  const defaultExample = examples[0] ?? null;
  const selectedExample = examples.find((example) => example.id === selectedExampleId) ?? defaultExample;
  const canSubmit = Boolean(selectedExample) && !captureStatusLoading && !captureStatusError;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !selectedExample) {
      return;
    }

    onSubmit({
      request: {
        mode: "replay",
        fixture_id: selectedExample.capturedFixture.id,
        events_url: selectedExample.capturedFixture.events_url ?? null,
        frame_interval_ms: selectedExample.capturedFixture.frame_interval_ms ?? null,
        modality: selectedExample.modality,
        duration_seconds: selectedExample.durationSeconds,
      },
      displayLabel: selectedExample.label,
      replayMeta: {
        modality: selectedExample.modality,
        durationSeconds: selectedExample.durationSeconds,
        label: selectedExample.label,
        previewUrl: selectedExample.modality === "text" ? null : selectedExample.previewUrl,
      },
      emotionAnalysisUrl: selectedExample.capturedFixture.emotion_analysis_url ?? null,
    });
  }

  const submitLabel = selectedExample
    ? busy
      ? "Decode in progress"
      : captureStatusLoading
        ? "Loading examples"
        : captureStatusError
          ? "Library unavailable"
          : "Run analysis"
    : captureStatusLoading
      ? "Loading examples"
      : "No examples";

  return (
    <>
      <AnimatePresence initial={false}>
        {visible ? (
          <motion.div
            key="composer"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 92, transition: { duration: 0.34, ease: [0.22, 1, 0.36, 1] } }}
            transition={{ duration: 0.44, ease: [0.16, 1, 0.3, 1] }}
            className={`pointer-events-none inset-x-0 bottom-0 z-40 px-4 pb-8 sm:px-6 lg:px-8 ${className ?? "fixed"}`}
          >
            <div className="pointer-events-auto mx-auto max-w-[860px]">
              <form
                onSubmit={handleSubmit}
                className="border border-slate-200 bg-white/94 px-4 py-4 shadow-[0_18px_60px_rgba(15,23,42,0.08)] backdrop-blur-xl sm:px-5"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div className="text-[10px] uppercase tracking-[0.34em] text-slate-400">
                      Example library
                    </div>
                    {captureStatusLoading ? (
                      <div className="text-[10px] uppercase tracking-[0.28em] text-slate-400">
                        loading examples...
                      </div>
                    ) : null}
                  </div>

                  {captureStatusError ? (
                    <div className="flex flex-col gap-3 border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                      <p>
                        The example library is unavailable right now. Analysis is disabled until the examples load again.
                      </p>
                      <button
                        type="button"
                        onClick={onRetryCaptureStatus}
                        className="w-fit border border-amber-300 px-3 py-2 text-[10px] uppercase tracking-[0.28em] text-amber-900 transition hover:bg-amber-100"
                      >
                        Retry library
                      </button>
                    </div>
                  ) : null}

                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                    <button
                      type="button"
                      onClick={() => setLibraryOpen(true)}
                      className="min-w-0 border border-slate-200 px-4 py-3 text-left transition hover:border-slate-300 hover:bg-slate-50"
                    >
                      <div className="text-[10px] uppercase tracking-[0.28em] text-slate-400">
                        Selected example
                      </div>
                      <div className="mt-1 truncate text-base leading-6 text-slate-950">
                        {selectedExample?.label ?? "No examples available"}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setLibraryOpen(true)}
                      className="border border-slate-200 px-4 py-3 text-[10px] uppercase tracking-[0.3em] text-slate-500 transition hover:border-slate-300 hover:text-slate-950"
                    >
                      Browse library
                    </button>

                    <button
                      type="submit"
                      disabled={!canSubmit || busy}
                      className="border border-slate-950 bg-slate-950 px-5 py-3 text-[10px] uppercase tracking-[0.34em] text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {submitLabel}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <ExampleLibraryModal
        open={libraryOpen}
        examples={examples}
        selectedId={selectedExampleId}
        onClose={() => setLibraryOpen(false)}
        onSelect={setSelectedExampleId}
      />
    </>
  );
}
