"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

import type { FrameEvent } from "@/lib/schemas";
import { useCortexStore } from "@/lib/store";

type ReplayTimelineProps = {
  visible: boolean;
  centerX: number | null;
  onPreviewFrame: (frame: FrameEvent | null) => void;
};

const FALLBACK_PLAYBACK_INTERVAL_MS = 180;
const PLAYBACK_RENDER_INTERVAL_MS = 1000 / 30;
const MEDIA_SYNC_DRIFT_SECONDS = 0.18;

export function ReplayTimeline({ visible, centerX, onPreviewFrame }: ReplayTimelineProps) {
  const frameHistory = useCortexStore((state) => state.frameHistory);
  const selectedFrameIndex = useCortexStore((state) => state.selectedFrameIndex);
  const replayMeta = useCortexStore((state) => state.replayMeta);
  const scrubToFrame = useCortexStore((state) => state.scrubToFrame);
  const [playing, setPlaying] = useState(false);
  const [manualPlayhead, setManualPlayhead] = useState<number | null>(null);
  const lastPlaybackTimestampRef = useRef<number | null>(null);
  const accumulatedPlaybackMsRef = useRef(0);
  const playbackRafRef = useRef(0);
  const playheadRef = useRef(0);
  const mediaRef = useRef<HTMLMediaElement | null>(null);

  const frameCount = frameHistory.length;
  const selectedIndex = selectedFrameIndex ?? Math.max(0, frameCount - 1);
  const playhead = Math.max(0, Math.min(manualPlayhead ?? selectedIndex, Math.max(frameCount - 1, 0)));
  const activeIndex = Math.round(playhead);
  const activeFrame = frameHistory[activeIndex] ?? null;
  const canScrub = visible && frameCount > 1 && replayMeta.modality !== "text";
  const durationSeconds = replayMeta.durationSeconds;
  const mediaDurationSeconds =
    typeof durationSeconds === "number" && Number.isFinite(durationSeconds) && durationSeconds > 0
      ? durationSeconds
      : null;
  const hasMediaStimulus =
    canScrub &&
    (replayMeta.modality === "audio" || replayMeta.modality === "video") &&
    Boolean(replayMeta.previewUrl);
  const elapsedSeconds =
    mediaDurationSeconds !== null
      ? (mediaDurationSeconds * playhead) / Math.max(frameCount - 1, 1)
      : null;
  const progressPercent = frameCount > 1 ? (playhead / (frameCount - 1)) * 100 : 0;
  const frameIntervalMs =
    mediaDurationSeconds !== null
      ? (mediaDurationSeconds * 1000) / Math.max(frameCount - 1, 1)
      : FALLBACK_PLAYBACK_INTERVAL_MS;
  const timeLabel =
    elapsedSeconds !== null && mediaDurationSeconds
      ? `${formatMediaTime(elapsedSeconds)} / ${formatMediaTime(mediaDurationSeconds)}`
      : `Frame ${activeIndex + 1} / ${frameCount}`;

  useEffect(() => {
    onPreviewFrame(canScrub ? interpolateFrame(frameHistory, playhead) : null);
  }, [canScrub, frameHistory, onPreviewFrame, playhead]);

  useEffect(() => {
    playheadRef.current = playhead;
  }, [playhead]);

  useEffect(() => {
    if (!canScrub || !playing) {
      return;
    }

    const tick = (timestamp: number) => {
      const previousTimestamp = lastPlaybackTimestampRef.current;
      lastPlaybackTimestampRef.current = timestamp;

      if (previousTimestamp === null) {
        playbackRafRef.current = window.requestAnimationFrame(tick);
        return;
      }

      accumulatedPlaybackMsRef.current += timestamp - previousTimestamp;

      if (accumulatedPlaybackMsRef.current >= PLAYBACK_RENDER_INTERVAL_MS) {
        const media = mediaRef.current;
        const mediaPlayhead =
          hasMediaStimulus && media && !media.paused && mediaDurationSeconds !== null
            ? (media.currentTime / mediaDurationSeconds) * (frameCount - 1)
            : null;
        const nextPlayhead = Math.min(
          mediaPlayhead ?? playheadRef.current + accumulatedPlaybackMsRef.current / frameIntervalMs,
          frameCount - 1,
        );
        accumulatedPlaybackMsRef.current = 0;
        playheadRef.current = nextPlayhead;
        setManualPlayhead(nextPlayhead);

        if (nextPlayhead >= frameCount - 1) {
          setPlaying(false);
          const endingMedia = mediaRef.current;
          if (endingMedia && mediaDurationSeconds !== null) {
            endingMedia.pause();
            endingMedia.currentTime = Math.max(mediaDurationSeconds - 0.04, 0);
          }
          scrubToFrame(frameCount - 1);
          return;
        }
      }

      playbackRafRef.current = window.requestAnimationFrame(tick);
    };

    lastPlaybackTimestampRef.current = null;
    accumulatedPlaybackMsRef.current = 0;
    playbackRafRef.current = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(playbackRafRef.current);
      lastPlaybackTimestampRef.current = null;
      accumulatedPlaybackMsRef.current = 0;
    };
  }, [canScrub, frameCount, frameIntervalMs, hasMediaStimulus, mediaDurationSeconds, playing, scrubToFrame]);

  useEffect(() => {
    if (!canScrub) {
      const timeoutId = window.setTimeout(() => {
        setPlaying(false);
        setManualPlayhead(null);
        mediaRef.current?.pause();
      }, 0);
      return () => window.clearTimeout(timeoutId);
    }
  }, [canScrub]);

  useEffect(() => {
    if (!playing) {
      mediaRef.current?.pause();
    }
  }, [playing]);

  function elapsedSecondsForPlayhead(value: number) {
    if (mediaDurationSeconds === null || frameCount <= 1) {
      return null;
    }
    return (mediaDurationSeconds * value) / Math.max(frameCount - 1, 1);
  }

  function syncMediaToPlayhead(value: number, shouldPlay: boolean) {
    const media = mediaRef.current;
    const targetSeconds = elapsedSecondsForPlayhead(value);
    if (!media || targetSeconds === null) {
      return;
    }

    const nativeDuration =
      Number.isFinite(media.duration) && media.duration > 0
        ? media.duration
        : mediaDurationSeconds ?? targetSeconds;
    const safeTarget = Math.max(0, Math.min(targetSeconds, Math.max(nativeDuration - 0.04, 0)));
    const maxDrift = shouldPlay ? MEDIA_SYNC_DRIFT_SECONDS : 0.01;
    if (Math.abs(media.currentTime - safeTarget) > maxDrift) {
      media.currentTime = safeTarget;
    }

    if (shouldPlay) {
      void media.play().catch(() => undefined);
    } else {
      media.pause();
    }
  }

  function previewDiscreteFrame(index: number) {
    const nextIndex = Math.max(0, Math.min(index, frameCount - 1));
    setPlaying(false);
    setManualPlayhead(nextIndex);
    playheadRef.current = nextIndex;
    syncMediaToPlayhead(nextIndex, false);
    scrubToFrame(nextIndex);
  }

  function togglePlayback() {
    const shouldPlay = !playing;
    if (playhead >= frameCount - 1) {
      setManualPlayhead(0);
      playheadRef.current = 0;
      scrubToFrame(0);
      syncMediaToPlayhead(0, shouldPlay);
    } else if (manualPlayhead === null) {
      setManualPlayhead(playhead);
      playheadRef.current = playhead;
      syncMediaToPlayhead(playhead, shouldPlay);
    } else {
      syncMediaToPlayhead(playhead, shouldPlay);
    }
    setPlaying(shouldPlay);
  }

  function scrubToPlayhead(value: number) {
    const nextPlayhead = Math.max(0, Math.min(value, frameCount - 1));
    setPlaying(false);
    setManualPlayhead(nextPlayhead);
    playheadRef.current = nextPlayhead;
    syncMediaToPlayhead(nextPlayhead, false);
    scrubToFrame(Math.round(nextPlayhead));
  }

  function handleRangeInput(event: ChangeEvent<HTMLInputElement>) {
    scrubToPlayhead(Number(event.target.value));
  }

  function handleRangePointerDown() {
    setPlaying(false);
    mediaRef.current?.pause();
  }

  function handleRangeKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      previewDiscreteFrame(activeIndex - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      previewDiscreteFrame(activeIndex + 1);
    }
  }

  function setAudioElement(element: HTMLAudioElement | null) {
    mediaRef.current = element;
  }

  function setVideoElement(element: HTMLVideoElement | null) {
    mediaRef.current = element;
  }

  return (
    <AnimatePresence initial={false}>
      {canScrub ? (
        <motion.div
          key="replay-timeline"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute bottom-28 z-40 w-[min(92vw,660px)] -translate-x-1/2 px-4"
          style={{ left: centerX ?? "50%" }}
        >
          <div className="pointer-events-auto rounded-[26px] border border-slate-200/80 bg-white/92 px-4 py-3 text-slate-950 shadow-[0_22px_70px_rgba(15,23,42,0.12)] backdrop-blur-2xl">
            {hasMediaStimulus ? (
              <div className="mb-3 flex items-center gap-3 rounded-[20px] border border-slate-200 bg-slate-50/80 p-2">
                {replayMeta.modality === "video" ? (
                  <video
                    ref={setVideoElement}
                    src={replayMeta.previewUrl ?? undefined}
                    preload="auto"
                    playsInline
                    className="h-16 w-28 rounded-[14px] bg-slate-950 object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-28 items-end justify-center gap-1 rounded-[14px] border border-slate-200 bg-white px-3 py-3">
                    <audio
                      ref={setAudioElement}
                      src={replayMeta.previewUrl ?? undefined}
                      preload="auto"
                    />
                    {Array.from({ length: 16 }).map((_, index) => (
                      <span
                        key={index}
                        className="w-1 rounded-full bg-slate-950/75"
                        style={{ height: `${12 + ((index * 11) % 34)}px` }}
                      />
                    ))}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-[0.26em] text-slate-400">
                    Synced stimulus
                  </div>
                  <div className="mt-1 truncate text-sm text-slate-700">
                    {replayMeta.label ?? "Selected media"}
                  </div>
                </div>
              </div>
            ) : null}
            <div className="flex items-center gap-3">
              <IconButton label="Previous frame" onClick={() => previewDiscreteFrame(activeIndex - 1)}>
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                  <path fill="currentColor" d="M7 6h2v12H7V6Zm3 6 9-6v12l-9-6Z" />
                </svg>
              </IconButton>

              <button
                type="button"
                aria-label={playing ? "Pause playback" : "Play frames"}
                onClick={togglePlayback}
                className="grid h-11 w-11 place-items-center rounded-full bg-slate-950 text-white shadow-[0_12px_34px_rgba(15,23,42,0.18)] transition hover:scale-[1.03] hover:bg-slate-800"
              >
                {playing ? (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                    <path fill="currentColor" d="M7 5h4v14H7V5Zm6 0h4v14h-4V5Z" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5" aria-hidden="true">
                    <path fill="currentColor" d="M8 5v14l11-7L8 5Z" />
                  </svg>
                )}
              </button>

              <IconButton label="Next frame" onClick={() => previewDiscreteFrame(activeIndex + 1)}>
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                  <path fill="currentColor" d="M15 6h2v12h-2V6ZM5 18V6l9 6-9 6Z" />
                </svg>
              </IconButton>

              <div className="min-w-0 flex-1">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <div className="truncate text-[11px] uppercase tracking-[0.22em] text-slate-400">
                    {activeFrame?.emphasis ?? "Neural timeline"}
                  </div>
                  <div className="shrink-0 font-mono text-[11px] text-slate-500">
                    {timeLabel}
                  </div>
                </div>
                <div className="relative h-6">
                  <div className="absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-slate-950"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                  <input
                    aria-label="Timeline frame"
                    type="range"
                    min={0}
                    max={frameCount - 1}
                    step="any"
                    value={playhead}
                    onChange={handleRangeInput}
                    onPointerDown={handleRangePointerDown}
                    onKeyDown={handleRangeKeyDown}
                    className="absolute inset-0 h-6 w-full cursor-pointer opacity-0"
                  />
                  <div
                    className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-slate-950 shadow-[0_0_0_4px_rgba(15,23,42,0.12)]"
                    style={{ left: `${progressPercent}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function interpolateFrame(frames: FrameEvent[], playhead: number): FrameEvent | null {
  if (!frames.length) {
    return null;
  }

  const lowerIndex = Math.max(0, Math.min(Math.floor(playhead), frames.length - 1));
  const upperIndex = Math.max(0, Math.min(Math.ceil(playhead), frames.length - 1));
  const lowerFrame = frames[lowerIndex];
  const upperFrame = frames[upperIndex];

  if (!lowerFrame || !upperFrame || lowerIndex === upperIndex) {
    return lowerFrame ?? upperFrame ?? null;
  }

  const blend = playhead - lowerIndex;
  return {
    ...lowerFrame,
    frame_index: Math.round(playhead),
    progress: lerp(lowerFrame.progress, upperFrame.progress, blend),
    emphasis: blend < 0.5 ? lowerFrame.emphasis : upperFrame.emphasis,
    activity_lh: interpolateActivity(lowerFrame.activity_lh, upperFrame.activity_lh, blend),
    activity_rh: interpolateActivity(lowerFrame.activity_rh, upperFrame.activity_rh, blend),
  };
}

function interpolateActivity(previous: number[], next: number[], blend: number) {
  const length = Math.min(previous.length, next.length);
  const output = new Array<number>(length);
  for (let index = 0; index < length; index += 1) {
    output[index] = lerp(previous[index] ?? 0, next[index] ?? 0, blend);
  }
  return output;
}

function lerp(start: number, end: number, blend: number) {
  return start + (end - start) * blend;
}

function IconButton({
  label,
  children,
  onClick,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid h-9 w-9 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-950"
    >
      {children}
    </button>
  );
}

function formatMediaTime(value: number) {
  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value - minutes * 60);
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
