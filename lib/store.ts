import { create } from "zustand";

import type { BrainHoverInfo } from "@/lib/brain-inspection";
import type { AnalysisSummary, FrameEvent, StreamEvent } from "@/lib/schemas";

export type AnalysisPhase = "idle" | "connecting" | "preparing" | "streaming" | "complete" | "error";

type CortexState = {
  phase: AnalysisPhase;
  statusText: string;
  provider: string | null;
  sessionId: string | null;
  currentPrompt: string;
  latestFrame: FrameEvent | null;
  summary: AnalysisSummary | null;
  errorMessage: string | null;
  hoverInfo: BrainHoverInfo | null;
  begin: (prompt: string) => void;
  applyEvent: (event: StreamEvent) => void;
  fail: (message: string) => void;
  setHoverInfo: (hoverInfo: BrainHoverInfo | null) => void;
  reset: () => void;
};

const initialState = {
  phase: "idle" as AnalysisPhase,
  statusText: "Awaiting a recorded example.",
  provider: null as string | null,
  sessionId: null as string | null,
  currentPrompt: "",
  latestFrame: null as FrameEvent | null,
  summary: null as AnalysisSummary | null,
  errorMessage: null as string | null,
  hoverInfo: null as BrainHoverInfo | null,
};

export const useCortexStore = create<CortexState>((set) => ({
  ...initialState,
  begin: (prompt) =>
    set({
      ...initialState,
      phase: "connecting",
      currentPrompt: prompt,
      statusText: "Opening the recorded replay stream.",
    }),
  applyEvent: (event) =>
    set((state) => {
      switch (event.type) {
        case "session.accepted":
          return {
            ...state,
            provider: event.provider,
            sessionId: event.session_id,
            statusText:
              event.provider === "recorded"
                ? "Connected to the recorded cortical replay stream."
                : "Connected to the live cortical inference stream.",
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
          return {
            ...state,
            phase: "streaming",
            latestFrame: event,
            sessionId: event.session_id,
            statusText: `${event.emphasis} • ${Math.round(event.progress * 100)}%`,
          };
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
  setHoverInfo: (hoverInfo) => set((state) => ({ ...state, hoverInfo })),
  reset: () => set(initialState),
}));
