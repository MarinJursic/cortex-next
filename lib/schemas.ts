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

export const EmotionEstimateSchema = z.object({
  label: z.string(),
  intensity: z.number(),
  confidence: z.number(),
  evidence: z.string(),
});

export const EmotionalArcPointSchema = z.object({
  phase: z.string(),
  emotion: z.string(),
  intensity: z.number(),
  explanation: z.string(),
});

export const EmotionAnalysisSchema = z.object({
  schema_version: z.number().int(),
  provider: z.string(),
  model: z.string(),
  generated_at: z.string(),
  source: z.object({
    fixture_id: z.string(),
    modality: z.enum(["text", "audio", "video"]),
    tribe_summary_sha256: z.string(),
    stream_events_sha256: z.string(),
  }),
  headline: z.string(),
  overview: z.string(),
  primary_emotions: z.array(EmotionEstimateSchema),
  emotional_arc: z.array(EmotionalArcPointSchema),
  audience_takeaways: z.array(z.string()),
  creative_notes: z.array(z.string()),
  cautions: z.array(z.string()),
});

export const SessionCreateResponseSchema = z.object({
  session_id: z.string(),
  ws_url: z.string().url(),
  expires_at: z.string(),
});

export const FixtureItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  modality: z.enum(["text", "audio", "video"]),
  use_case: z.string(),
  source_provider: z.string(),
  description: z.string().nullable().optional(),
  client_use_case: z.string().nullable().optional(),
  what_it_represents: z.string().nullable().optional(),
  why_selected: z.string().nullable().optional(),
  expected_output: z.string().nullable().optional(),
  source_url: z.string().nullable().optional(),
  text: z.string().nullable().optional(),
  preview_url: z.string().nullable().optional(),
  request_url: z.string().nullable().optional(),
  events_url: z.string().nullable().optional(),
  summary_url: z.string().nullable().optional(),
  metadata_url: z.string().nullable().optional(),
  emotion_analysis_url: z.string().nullable().optional(),
  frame_interval_ms: z.number().int().nullable().optional(),
});

export const FixtureListResponseSchema = z.object({
  fixtures: z.array(FixtureItemSchema),
});

export const RecordedRuntimeManifestSchema = z.object({
  generated_at: z.string().nullable().optional(),
  provider: z.string().nullable().optional(),
  fixtures: z.array(FixtureItemSchema),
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
export type EmotionAnalysis = z.infer<typeof EmotionAnalysisSchema>;
export type FrameEvent = z.infer<typeof FrameEventSchema>;
export type FixtureItem = z.infer<typeof FixtureItemSchema>;
export type RecordedRuntimeManifest = z.infer<typeof RecordedRuntimeManifestSchema>;
export type StreamEvent = z.infer<typeof StreamEventSchema>;
export type TopRegion = z.infer<typeof TopRegionSchema>;
