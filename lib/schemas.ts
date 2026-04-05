import { z } from "zod";

export const AnalysisScoreSchema = z.object({
  id: z.string(),
  label: z.string(),
  display_value: z.string(),
  numeric_value: z.number().nullable().optional(),
  fraction: z.number().nullable().optional(),
  detail: z.string().nullable().optional(),
});

export const AnalysisInsightSchema = z.object({
  id: z.string(),
  label: z.string(),
  verdict: z.string(),
  fraction: z.number().nullable().optional(),
  detail: z.string().nullable().optional(),
});

export const BrainGuideParcelSchema = z.object({
  id: z.number().int(),
  canonical: z.string(),
  displayName: z.string(),
  systemId: z.string(),
  systemLabel: z.string(),
  systemDescription: z.string(),
  roleLabel: z.string().optional(),
  roleDescription: z.string().optional(),
});

export const BrainGuideSchema = z.object({
  verticesPerHemisphere: z.number().int(),
  parcels: z.array(BrainGuideParcelSchema),
  left: z.object({
    vertexToParcelId: z.array(z.number().int()),
  }),
  right: z.object({
    vertexToParcelId: z.array(z.number().int()),
  }),
});

export const TopRegionSchema = z.object({
  id: z.string(),
  label: z.string(),
  intensity: z.number(),
  display_value: z.string(),
  fraction: z.number().nullable().optional(),
  hemisphere: z.string().nullable().optional(),
  parcel_canonical: z.string().nullable().optional(),
  system_label: z.string().nullable().optional(),
  role_label: z.string().nullable().optional(),
  role_description: z.string().nullable().optional(),
});

export const AnalysisSummarySchema = z.object({
  headline: z.string(),
  narrative: z.string(),
  provider: z.string(),
  insights_title: z.string(),
  insights: z.array(AnalysisInsightSchema),
  recommendations_title: z.string(),
  recommendations: z.array(z.string()),
  scores_title: z.string(),
  scores: z.array(AnalysisScoreSchema),
  top_regions_title: z.string(),
  top_regions: z.array(TopRegionSchema),
});

export const SessionCreateResponseSchema = z.object({
  session_id: z.string(),
  ws_url: z.string().url(),
  expires_at: z.string(),
});

const SessionAcceptedEventSchema = z.object({
  type: z.literal("session.accepted"),
  session_id: z.string(),
  provider: z.string(),
});

const PreparingEventSchema = z.object({
  type: z.literal("analysis.preparing_events"),
  session_id: z.string(),
  message: z.string(),
});

const StartedEventSchema = z.object({
  type: z.literal("analysis.started"),
  session_id: z.string(),
  total_frames: z.number().int(),
  message: z.string(),
});

const FrameEventSchema = z.object({
  type: z.literal("analysis.frame"),
  session_id: z.string(),
  frame_index: z.number().int(),
  total_frames: z.number().int(),
  progress: z.number(),
  activity_lh: z.array(z.number()),
  activity_rh: z.array(z.number()),
  emphasis: z.string(),
});

const SummaryEventSchema = z.object({
  type: z.literal("analysis.summary"),
  session_id: z.string(),
  headline: z.string(),
  narrative: z.string(),
  provider: z.string(),
  insights_title: z.string(),
  insights: z.array(AnalysisInsightSchema),
  recommendations_title: z.string(),
  recommendations: z.array(z.string()),
  scores_title: z.string(),
  scores: z.array(AnalysisScoreSchema),
  top_regions_title: z.string(),
  top_regions: z.array(TopRegionSchema),
});

const ErrorEventSchema = z.object({
  type: z.literal("analysis.error"),
  session_id: z.string(),
  message: z.string(),
});

const DoneEventSchema = z.object({
  type: z.literal("analysis.done"),
  session_id: z.string(),
});

export const StreamEventSchema = z.discriminatedUnion("type", [
  SessionAcceptedEventSchema,
  PreparingEventSchema,
  StartedEventSchema,
  FrameEventSchema,
  SummaryEventSchema,
  ErrorEventSchema,
  DoneEventSchema,
]);

export type AnalysisSummary = z.infer<typeof AnalysisSummarySchema>;
export type BrainGuide = z.infer<typeof BrainGuideSchema>;
export type FrameEvent = z.infer<typeof FrameEventSchema>;
export type StreamEvent = z.infer<typeof StreamEventSchema>;
export type TopRegion = z.infer<typeof TopRegionSchema>;
