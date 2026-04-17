"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore } from "react";

import type { ExampleLibraryEntry } from "@/lib/example-library";

const MODALITY_LABELS: Record<ExampleLibraryEntry["modality"], string> = {
  text: "Text",
  audio: "Audio",
  video: "Video",
};

const previewObjectUrls = new Map<string, string>();
const previewWarmPromises = new Map<string, Promise<void>>();
const previewListeners = new Map<string, Set<() => void>>();

function subscribeToPreview(url: string, listener: () => void) {
  const listeners = previewListeners.get(url) ?? new Set<() => void>();
  listeners.add(listener);
  previewListeners.set(url, listeners);
  return () => {
    const current = previewListeners.get(url);
    if (!current) {
      return;
    }
    current.delete(listener);
    if (current.size === 0) {
      previewListeners.delete(url);
    }
  };
}

function notifyPreview(url: string) {
  previewListeners.get(url)?.forEach((listener) => listener());
}

function warmPreviewAsset(example: ExampleLibraryEntry) {
  if (example.modality === "text" || !example.previewUrl) {
    return;
  }
  if (typeof window === "undefined") {
    return;
  }
  if (previewObjectUrls.has(example.previewUrl) || previewWarmPromises.has(example.previewUrl)) {
    return;
  }

  const previewUrl = example.previewUrl;
  const promise = fetch(previewUrl, {
    cache: "force-cache",
    mode: "cors",
  })
    .then((response) => {
      if (!response.ok) {
        throw new Error(`Failed to warm preview asset: ${response.status}`);
      }
      return response.blob();
    })
    .then((blob) => {
      if (!previewObjectUrls.has(previewUrl)) {
        previewObjectUrls.set(previewUrl, URL.createObjectURL(blob));
      }
    })
    .catch(() => {
      return;
    })
    .finally(() => {
      previewWarmPromises.delete(previewUrl);
      notifyPreview(previewUrl);
    });

  previewWarmPromises.set(previewUrl, promise);
}

function formatDurationSeconds(value: number | null) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return null;
  }
  const rounded = value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded}s`;
}

type ExampleLibraryModalProps = {
  open: boolean;
  examples: ExampleLibraryEntry[];
  selectedId: string | null;
  onClose: () => void;
  onSelect: (id: string) => void;
};

export function ExampleLibraryModal({
  open,
  examples,
  selectedId,
  onClose,
  onSelect,
}: ExampleLibraryModalProps) {
  const [query, setQuery] = useState("");
  const [modalityFilter, setModalityFilter] = useState<"all" | ExampleLibraryEntry["modality"]>("all");
  const [groupFilter, setGroupFilter] = useState<string>("all");
  const [emotionFilter, setEmotionFilter] = useState<string>("all");
  const deferredQuery = useDeferredValue(query);

  const groups = useMemo(
    () => Array.from(new Set(examples.map((example) => example.useCaseGroup))).sort(),
    [examples],
  );
  const emotions = useMemo(
    () => Array.from(new Set(examples.flatMap((example) => example.emotions))).sort(),
    [examples],
  );

  const filtered = useMemo(() => {
    const normalizedQuery = deferredQuery.trim().toLowerCase();
    return examples.filter((example) => {
      if (modalityFilter !== "all" && example.modality !== modalityFilter) {
        return false;
      }
      if (groupFilter !== "all" && example.useCaseGroup !== groupFilter) {
        return false;
      }
      if (emotionFilter !== "all" && !example.emotions.includes(emotionFilter)) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      const haystack = [
        example.label,
        example.clientUseCase,
        example.useCaseGroup,
        example.whatItRepresents,
        example.whySelected,
        example.expectedOutput,
        example.sourceLabel ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [deferredQuery, emotionFilter, examples, groupFilter, modalityFilter]);

  const selectedExample =
    filtered.find((example) => example.id === selectedId) ??
    examples.find((example) => example.id === selectedId) ??
    filtered[0] ??
    examples[0] ??
    null;
  const selectedIndex = selectedExample
    ? filtered.findIndex((example) => example.id === selectedExample.id)
    : -1;
  const selectedDurationLabel = formatDurationSeconds(selectedExample?.durationSeconds ?? null);
  const warmupExamples = useMemo(() => {
    if (!selectedExample) {
      return [];
    }

    const nearby = new Map<string, ExampleLibraryEntry>();
    nearby.set(selectedExample.id, selectedExample);

    if (selectedIndex >= 0) {
      for (let offset = -3; offset <= 3; offset += 1) {
        const example = filtered[selectedIndex + offset];
        if (example) {
          nearby.set(example.id, example);
        }
      }
    }

    return Array.from(nearby.values()).filter((example) => example.modality !== "text" && example.previewUrl);
  }, [filtered, selectedExample, selectedIndex]);

  useEffect(() => {
    if (!open) {
      return;
    }
    warmupExamples.forEach(warmPreviewAsset);
  }, [open, warmupExamples]);

  useEffect(() => {
    if (!open) {
      return;
    }
    filtered.slice(0, 8).forEach(warmPreviewAsset);
  }, [filtered, open]);

  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div key="example-library-modal" className="fixed inset-0 z-[70]">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-[radial-gradient(circle_at_50%_18%,rgba(96,165,250,0.14),transparent_24%),linear-gradient(180deg,rgba(2,6,23,0.42),rgba(2,6,23,0.78))] backdrop-blur-2xl"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.99 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-2 flex flex-col overflow-hidden border border-white/12 bg-white/92 shadow-[0_40px_120px_rgba(2,6,23,0.32)] backdrop-blur-xl sm:inset-4"
          >
            <div className="flex items-start justify-between gap-6 border-b border-slate-200 px-5 py-4 sm:px-6">
                <div>
                  <div className="text-[10px] uppercase tracking-[0.34em] text-slate-400">
                    Cortex Example Library
                  </div>
                  <div className="mt-2 text-2xl leading-tight text-slate-950">
                    Browse examples
                  </div>
                </div>
              <button
                type="button"
                onClick={onClose}
                className="border border-slate-200 px-3 py-2 text-[10px] uppercase tracking-[0.28em] text-slate-500 transition hover:border-slate-300 hover:text-slate-950"
              >
                Close
              </button>
            </div>

            <div className="grid min-h-0 flex-1 gap-0 lg:grid-cols-[minmax(0,0.92fr)_minmax(360px,0.86fr)]">
              <div className="flex min-h-0 flex-col border-b border-slate-200 lg:border-b-0 lg:border-r">
                <div className="border-b border-slate-200 px-5 py-4 sm:px-6">
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search examples, use cases, emotions, or sources"
                    className="h-12 w-full border-b border-slate-200 bg-transparent px-0 text-base text-slate-950 outline-none placeholder:text-slate-400"
                  />
                  <div className="mt-4 flex flex-wrap gap-2">
                    {(["all", "text", "audio", "video"] as const).map((option) => (
                      <FilterChip
                        key={option}
                        active={modalityFilter === option}
                        label={option === "all" ? "All formats" : MODALITY_LABELS[option]}
                        onClick={() => setModalityFilter(option)}
                      />
                    ))}
                  </div>
                  <div className="mt-3 grid gap-3 xl:grid-cols-2">
                    <select
                      value={groupFilter}
                      onChange={(event) => setGroupFilter(event.target.value)}
                      className="h-11 border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none"
                    >
                      <option value="all">All use cases</option>
                      {groups.map((group) => (
                        <option key={group} value={group}>
                          {group}
                        </option>
                      ))}
                    </select>
                    <select
                      value={emotionFilter}
                      onChange={(event) => setEmotionFilter(event.target.value)}
                      className="h-11 border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none"
                    >
                      <option value="all">All emotions</option>
                      {emotions.map((emotion) => (
                        <option key={emotion} value={emotion}>
                          {emotion}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-24 [scroll-padding-bottom:6rem] sm:px-6 sm:pb-32 sm:[scroll-padding-bottom:8rem]">
                  <div className="mb-3 text-[10px] uppercase tracking-[0.28em] text-slate-400">
                    {filtered.length} examples visible
                  </div>
                  <div className="space-y-3">
                    {filtered.map((example) => {
                      const selected = example.id === selectedExample?.id;
                      const durationLabel = formatDurationSeconds(example.durationSeconds);
                      return (
                        <button
                          key={example.id}
                          type="button"
                          onClick={() => onSelect(example.id)}
                          onFocus={() => warmPreviewAsset(example)}
                          onMouseEnter={() => warmPreviewAsset(example)}
                          className={`block w-full border p-4 text-left transition ${
                            selected
                              ? "border-slate-950 bg-slate-950 text-white"
                              : "border-slate-200 bg-white text-slate-800 hover:border-slate-300"
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-[0.24em]">
                            <span className={selected ? "text-white/70" : "text-slate-400"}>
                              {MODALITY_LABELS[example.modality]}
                            </span>
                            <span className={selected ? "text-white/60" : "text-slate-300"}>/</span>
                            <span className={selected ? "text-white/70" : "text-slate-400"}>
                              Cortex
                            </span>
                            {durationLabel ? (
                              <>
                                <span className={selected ? "text-white/60" : "text-slate-300"}>/</span>
                                <span className={selected ? "text-white/70" : "text-slate-400"}>{durationLabel}</span>
                              </>
                            ) : null}
                          </div>
                          <div className="mt-3 text-base leading-6">{example.label}</div>
                          <div className={`mt-2 text-sm leading-6 ${selected ? "text-white/72" : "text-slate-600"}`}>
                            {example.clientUseCase}
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {example.emotions.slice(0, 3).map((emotion) => (
                              <span
                                key={emotion}
                                className={`px-2 py-1 text-[10px] uppercase tracking-[0.18em] ${
                                  selected
                                    ? "border border-white/20 text-white/70"
                                    : "border border-slate-200 text-slate-400"
                                }`}
                              >
                                {emotion}
                              </span>
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="min-h-0 flex flex-col">
                {selectedExample ? (
                  <>
                    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
                      <MediaPreviewCard example={selectedExample} />

                      <div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-[0.24em] text-slate-400">
                        <span className="border border-slate-200 px-2 py-1">
                          {MODALITY_LABELS[selectedExample.modality]}
                        </span>
                        <span className="border border-slate-200 px-2 py-1">
                          Cortex analysis
                        </span>
                        {selectedDurationLabel ? (
                          <span className="border border-slate-200 px-2 py-1">{selectedDurationLabel}</span>
                        ) : null}
                        <span className="border border-slate-200 px-2 py-1">{selectedExample.useCaseGroup}</span>
                      </div>
                      <div className="mt-4 text-3xl leading-tight text-slate-950">{selectedExample.label}</div>
                      <div className="mt-3 text-sm leading-6 text-slate-600">
                        {selectedExample.clientUseCase}
                      </div>

                      <DetailBlock
                        title="What it represents"
                        content={selectedExample.whatItRepresents}
                      />
                      <DetailBlock title="Why this example" content={selectedExample.whySelected} />
                      <DetailBlock title="Expected output" content={selectedExample.expectedOutput} />

                      <div className="mt-5">
                        <div className="text-[10px] uppercase tracking-[0.3em] text-slate-400">
                          Emotional tags
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {selectedExample.emotions.map((emotion) => (
                            <span
                              key={emotion}
                              className="border border-slate-200 px-2 py-1 text-[10px] uppercase tracking-[0.18em] text-slate-500"
                            >
                              {emotion}
                            </span>
                          ))}
                        </div>
                      </div>

                      {selectedExample.sourceUrl ? (
                        <div className="mt-5">
                          <div className="text-[10px] uppercase tracking-[0.3em] text-slate-400">
                            Source
                          </div>
                          <a
                            href={selectedExample.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-3 inline-block text-sm leading-6 text-slate-700 underline decoration-slate-300 underline-offset-4 transition hover:text-slate-950"
                          >
                            {selectedExample.sourceLabel ?? "View source"}
                          </a>
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-col gap-3 border-t border-slate-200 bg-white/95 px-5 py-4 shadow-[0_-18px_50px_rgba(15,23,42,0.06)] backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between sm:px-6">
                      <div className="text-sm leading-6 text-slate-600">
                        Use this stimulus to generate the cortical readout.
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(selectedExample.id);
                          onClose();
                        }}
                        className="w-fit border border-slate-950 bg-slate-950 px-4 py-3 text-[10px] uppercase tracking-[0.32em] text-white transition hover:bg-slate-800"
                      >
                        Use this example
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-sm leading-6 text-slate-500">
                    No examples match the current filters.
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function FilterChip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3 py-2 text-[10px] uppercase tracking-[0.24em] transition ${
        active
          ? "border border-slate-950 bg-slate-950 text-white"
          : "border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-950"
      }`}
    >
      {label}
    </button>
  );
}

function DetailBlock({ title, content }: { title: string; content: string }) {
  return (
    <div className="mt-5">
      <div className="text-[10px] uppercase tracking-[0.3em] text-slate-400">{title}</div>
      <div className="mt-2 text-sm leading-6 text-slate-700">{content}</div>
    </div>
  );
}

function MediaPreviewCard({ example }: { example: ExampleLibraryEntry }) {
  const previewSrc = useBufferedPreviewUrl(example);

  return (
    <div className="mb-6 overflow-hidden border border-slate-200 bg-[linear-gradient(180deg,rgba(248,250,252,0.92),rgba(241,245,249,0.85))]">
      <div className="border-b border-slate-200 px-4 py-3 text-[10px] uppercase tracking-[0.3em] text-slate-400">
        Preview
      </div>
      <div className="p-4">
        {example.modality === "text" ? (
          <div className="border border-slate-200 bg-white p-4">
            <div className="text-[10px] uppercase tracking-[0.28em] text-slate-400">Text stimulus</div>
            <div className="mt-3 text-base leading-8 text-slate-800">
              {example.text ?? "This text stimulus is available, but the raw authored text is not embedded in the current listing."}
            </div>
          </div>
        ) : previewSrc ? (
          example.modality === "audio" ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div className="border border-slate-200 bg-white p-4">
                  <div className="text-[10px] uppercase tracking-[0.28em] text-slate-400">Audio preview</div>
                  <div className="mt-3 text-sm leading-6 text-slate-600">
                    Preview the emotional texture and pacing before selecting the example.
                  </div>
                </div>
                <div className="flex items-end gap-1 border border-slate-200 bg-white px-4 py-4">
                  {Array.from({ length: 18 }).map((_, index) => (
                    <span
                      key={index}
                      className="w-1.5 bg-slate-950/75"
                      style={{ height: `${18 + ((index * 13) % 44)}px` }}
                    />
                  ))}
                </div>
              </div>
              <audio controls preload="auto" className="w-full" src={previewSrc}>
                Your browser does not support audio playback.
              </audio>
            </div>
          ) : (
            <div className="space-y-4">
              <video
                controls
                preload="auto"
                playsInline
                className="aspect-video w-full border border-slate-200 bg-slate-950 object-cover"
                src={previewSrc}
              >
                Your browser does not support video playback.
              </video>
              <div className="text-sm leading-6 text-slate-600">
                Preview the clip before selecting it. Nearby media are warmed in the background so switching feels
                immediate.
              </div>
            </div>
          )
        ) : (
          <div className="border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-600">
            Preview is not available for this source yet.
          </div>
        )}
      </div>
    </div>
  );
}

function useBufferedPreviewUrl(example: ExampleLibraryEntry) {
  const previewUrl = example.modality === "text" ? null : example.previewUrl;

  useEffect(() => {
    if (!previewUrl) {
      return;
    }
    warmPreviewAsset(example);
  }, [example, previewUrl]);

  return useSyncExternalStore(
    (onStoreChange) => (previewUrl ? subscribeToPreview(previewUrl, onStoreChange) : () => {}),
    () => (previewUrl ? previewObjectUrls.get(previewUrl) ?? previewUrl : null),
    () => (previewUrl ? previewObjectUrls.get(previewUrl) ?? previewUrl : null),
  );
}
