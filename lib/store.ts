import { create } from "zustand";

import type { BrainHoverInfo } from "@/lib/brain-inspection";
import type { AnalysisSummary, FrameEvent, StreamEvent } from "@/lib/schemas";

export type AnalysisPhase = "idle" | "connecting" | "preparing" | "streaming" | "complete" | "error";

export type ReplayMeta = {
  modality: "text" | "audio" | "video" | null;
  durationSeconds: number | null;
  label: string | null;
  previewUrl: string | null;
};

type CortexState = {
  phase: AnalysisPhase;
  statusText: string;
  provider: string | null;
  sessionId: string | null;
  currentPrompt: string;
  latestFrame: FrameEvent | null;
  frameHistory: FrameEvent[];
  selectedFrameIndex: number | null;
  replayMeta: ReplayMeta;
  summary: AnalysisSummary | null;
  errorMessage: string | null;
  hoverInfo: BrainHoverInfo | null;
  begin: (prompt: string, replayMeta?: Partial<ReplayMeta>) => void;
  applyEvent: (event: StreamEvent) => void;
  fail: (message: string) => void;
  scrubToFrame: (index: number) => void;
  setHoverInfo: (hoverInfo: BrainHoverInfo | null) => void;
  reset: () => void;
};

const initialState = {
  phase: "idle" as AnalysisPhase,
  statusText: "Awaiting an example.",
  provider: null as string | null,
  sessionId: null as string | null,
  currentPrompt: "",
  latestFrame: null as FrameEvent | null,
  frameHistory: [] as FrameEvent[],
  selectedFrameIndex: null as number | null,
  replayMeta: {
    modality: null,
    durationSeconds: null,
    label: null,
    previewUrl: null,
  } as ReplayMeta,
  summary: null as AnalysisSummary | null,
  errorMessage: null as string | null,
  hoverInfo: null as BrainHoverInfo | null,
};

export const useCortexStore = create<CortexState>((set) => ({
  ...initialState,
  begin: (prompt, replayMeta) =>
    set({
      ...initialState,
      phase: "connecting",
      currentPrompt: prompt,
      replayMeta: {
        modality: replayMeta?.modality ?? null,
        durationSeconds: replayMeta?.durationSeconds ?? null,
        label: replayMeta?.label ?? prompt,
        previewUrl: replayMeta?.previewUrl ?? null,
      },
      statusText: "Opening the cortical analysis stream.",
    }),
  applyEvent: (event) =>
    set((state) => {
      switch (event.type) {
        case "session.accepted":
          return {
            ...state,
            provider: event.provider,
            sessionId: event.session_id,
            statusText: "Connected to the cortical inference stream.",
          };
        case "analysis.preparing_events":
          return {
            ...state,
            phase: "preparing",
            sessionId: event.session_id,
            statusText: event.message,
          };
        case "analysis.started":
          return {
            ...state,
            phase: "streaming",
            sessionId: event.session_id,
            statusText: event.message,
          };
        case "analysis.frame":
          {
            const frameHistory = [...state.frameHistory, event];
            return {
              ...state,
              phase: "streaming",
              latestFrame: event,
              frameHistory,
              selectedFrameIndex: frameHistory.length - 1,
              sessionId: event.session_id,
              statusText: `${event.emphasis} • ${Math.round(event.progress * 100)}%`,
            };
          }
        case "analysis.summary": {
          return {
            ...state,
            phase: "complete",
            sessionId: event.session_id,
            provider: event.provider,
            summary: {
              headline: event.headline,
              narrative: event.narrative,
              provider: event.provider,
              insights_title: event.insights_title,
              insights: event.insights,
              recommendations_title: event.recommendations_title,
              recommendations: event.recommendations,
              scores_title: event.scores_title,
              scores: event.scores,
              top_regions_title: event.top_regions_title,
              top_regions: event.top_regions,
            },
            statusText: event.headline,
            errorMessage: null,
          };
        }
        case "analysis.error":
          return {
            ...state,
            phase: "error",
            sessionId: event.session_id,
            errorMessage: event.message,
            statusText: "The analysis stream failed.",
          };
        case "analysis.done":
          return state.summary
            ? {
                ...state,
                phase: "complete",
                sessionId: event.session_id,
              }
            : state;
        default:
          return state;
      }
    }),
  fail: (message) =>
    set((state) => ({
      ...state,
      phase: "error",
      errorMessage: message,
      statusText: "The analysis stream failed.",
    })),
  scrubToFrame: (index) =>
    set((state) => {
      if (!state.frameHistory.length) {
        return state;
      }
      const nextIndex = Math.max(0, Math.min(index, state.frameHistory.length - 1));
      const nextFrame = state.frameHistory[nextIndex] ?? state.latestFrame;
      return {
        ...state,
        latestFrame: nextFrame,
        selectedFrameIndex: nextIndex,
        statusText: nextFrame
          ? `${nextFrame.emphasis} • frame ${nextIndex + 1}/${state.frameHistory.length}`
          : state.statusText,
      };
    }),
  setHoverInfo: (hoverInfo) => set((state) => ({ ...state, hoverInfo })),
  reset: () => set(initialState),
}));
