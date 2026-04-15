"use client";

import { motion } from "framer-motion";

import type { AnalysisSummary, EmotionAnalysis } from "@/lib/schemas";
import type { AnalysisPhase } from "@/lib/store";

type ScorePanelProps = {
  phase: AnalysisPhase;
  summary: AnalysisSummary | null;
  emotionAnalysis: EmotionAnalysis | null;
  emotionAnalysisLoading: boolean;
  emotionAnalysisError: string | null;
  errorMessage: string | null;
  onReset: () => void;
};

export function ScorePanel({
  phase,
  summary,
  emotionAnalysis,
  emotionAnalysisLoading,
  emotionAnalysisError,
  errorMessage,
  onReset,
}: ScorePanelProps) {
  if (phase === "error") {
    return (
      <aside className="max-h-full overflow-y-auto overscroll-contain border border-slate-200 bg-white/96 p-7 shadow-[0_28px_90px_rgba(15,23,42,0.1)] backdrop-blur-xl supports-[scrollbar-gutter:stable]:[scrollbar-gutter:stable]">
        <div className="text-[11px] uppercase tracking-[0.38em] text-rose-500">
          Neural stream error
        </div>
        <h2 className="mt-4 font-[family-name:var(--font-display)] text-[2.25rem] leading-[0.94] text-slate-950">
          The decode cycle stopped before completion.
        </h2>
        <p className="mt-4 text-sm leading-6 text-slate-600">
          {errorMessage ??
            "The backend did not return a usable response. Check the FastAPI service and try again."}
        </p>
        <button
          type="button"
          onClick={onReset}
          className="mt-8 inline-flex h-14 items-center justify-center border border-slate-950 bg-slate-950 px-8 text-[11px] uppercase tracking-[0.4em] text-white transition hover:bg-slate-800"
        >
          Reset scene
        </button>
      </aside>
    );
  }

  if (!summary) {
    return null;
  }

  return (
    <aside className="max-h-full overflow-y-auto overscroll-contain border border-slate-200 bg-white/96 p-7 shadow-[0_28px_90px_rgba(15,23,42,0.1)] backdrop-blur-xl supports-[scrollbar-gutter:stable]:[scrollbar-gutter:stable]">
      <motion.div
        initial={{ opacity: 0, x: 18 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="text-[11px] uppercase tracking-[0.38em] text-slate-500">
          Neural readout
        </div>
        <h2 className="mt-5 font-[family-name:var(--font-display)] text-[2.2rem] leading-[0.94] text-slate-950">
          {summary.headline}
        </h2>
        <p className="mt-4 text-sm leading-6 text-slate-600">{summary.narrative}</p>

        <div className="mt-5 text-[10px] uppercase tracking-[0.32em] text-slate-400">
          TRIBE v2 cortical decode
        </div>

        <EmotionAnalysisSection
          analysis={emotionAnalysis}
          loading={emotionAnalysisLoading}
          error={emotionAnalysisError}
        />

        <div className="mt-8">
          <div className="text-[11px] uppercase tracking-[0.32em] text-slate-500">
            {summary.insights_title}
          </div>
          <div className="mt-4 grid gap-4">
            {summary.insights.map((insight) => (
              <div key={insight.id} className="border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.3em] text-slate-400">
                      {insight.label}
                    </div>
                    <div className="mt-2 text-lg leading-5 text-slate-950">{insight.verdict}</div>
                  </div>
                  {typeof insight.fraction === "number" ? (
                    <div
                      className="text-right text-[11px] uppercase tracking-[0.24em]"
                      style={{ color: activityColor(insight.fraction) }}
                    >
                      {Math.round(Math.max(0, Math.min(insight.fraction, 1)) * 100)}%
                    </div>
                  ) : null}
                </div>
                {typeof insight.fraction === "number" ? (
                  <div className="mt-4 h-px bg-slate-200">
                    <div
                      className="h-px"
                      style={{
                        width: `${Math.max(0, Math.min(insight.fraction, 1)) * 100}%`,
                        background: activityGradient(),
                      }}
                    />
                  </div>
                ) : null}
                {insight.detail ? (
                  <p className="mt-3 text-[12px] leading-5 text-slate-500">{insight.detail}</p>
                ) : null}
              </div>
            ))}
          </div>
        </div>

        {summary.recommendations.length > 0 ? (
          <div className="mt-8 border-t border-slate-200 pt-6">
            <div className="text-[11px] uppercase tracking-[0.32em] text-slate-500">
              {summary.recommendations_title}
            </div>
            <div className="mt-4 space-y-3">
              {summary.recommendations.map((recommendation) => (
                <p key={recommendation} className="border border-slate-200 bg-white px-4 py-3 text-[12px] leading-5 text-slate-600">
                  {recommendation}
                </p>
              ))}
            </div>
          </div>
        ) : null}

        <details className="mt-8 border-t border-slate-200 pt-6">
          <summary className="cursor-pointer text-[11px] uppercase tracking-[0.32em] text-slate-500">
            See technical TRIBE data
          </summary>

          <div className="mt-6 space-y-6">
            <div className="text-[11px] uppercase tracking-[0.32em] text-slate-500">
              {summary.scores_title}
            </div>
            {summary.scores.map((score) => (
              <div key={score.id}>
                <div className="flex items-center justify-between gap-6 text-[12px] uppercase tracking-[0.24em] text-slate-500">
                  <span>{score.label}</span>
                  <span style={{ color: typeof score.fraction === "number" ? activityColor(score.fraction) : undefined }}>
                    {score.display_value}
                  </span>
                </div>
                {typeof score.fraction === "number" ? (
                  <div className="mt-4 h-px bg-slate-200">
                    <div
                      className="h-px"
                      style={{
                        width: `${Math.max(0, Math.min(score.fraction, 1)) * 100}%`,
                        background: activityGradient(),
                      }}
                    />
                  </div>
                ) : null}
                {score.detail ? (
                  <p className="mt-3 text-[12px] leading-5 text-slate-500">{score.detail}</p>
                ) : null}
              </div>
            ))}
          </div>

          <div className="mt-8 border-t border-slate-200 pt-6">
            <div className="text-[11px] uppercase tracking-[0.32em] text-slate-500">
              {summary.top_regions_title}
            </div>
            <div className="mt-4 space-y-3">
              {summary.top_regions.map((region) => (
                <div key={region.id}>
                  <div className="flex items-center justify-between text-[12px] uppercase tracking-[0.22em] text-slate-500">
                    <span>{region.label}</span>
                    <span style={{ color: typeof region.fraction === "number" ? activityColor(region.fraction) : undefined }}>
                      {typeof region.fraction === "number"
                        ? `${Math.round(Math.max(0, Math.min(region.fraction, 1)) * 100)}%`
                        : region.display_value}
                    </span>
                  </div>
                  {region.role_label ? (
                    <div className="mt-2 text-[10px] uppercase tracking-[0.24em] text-slate-400">
                      {region.role_label}
                    </div>
                  ) : null}
                  {typeof region.fraction === "number" ? (
                    <div className="mt-3 h-px bg-slate-200">
                      <div
                        className="h-px"
                        style={{
                          width: `${Math.max(0, Math.min(region.fraction, 1)) * 100}%`,
                          background: activityGradient(),
                        }}
                      />
                    </div>
                  ) : null}
                  {region.role_description ? (
                    <p className="mt-3 text-[12px] leading-5 text-slate-500">{region.role_description}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </details>

        <button
          type="button"
          onClick={onReset}
          className="mt-8 inline-flex h-14 w-full items-center justify-center border border-slate-950 bg-slate-950 px-8 text-[11px] uppercase tracking-[0.4em] text-white transition hover:bg-slate-800"
        >
          Terminate simulation
        </button>
      </motion.div>
    </aside>
  );
}

function EmotionAnalysisSection({
  analysis,
  loading,
  error,
}: {
  analysis: EmotionAnalysis | null;
  loading: boolean;
  error: string | null;
}) {
  if (loading) {
    return (
      <div className="mt-8 border border-slate-200 bg-white p-4">
        <div className="text-[11px] uppercase tracking-[0.32em] text-slate-500">
          Emotion estimate
        </div>
        <p className="mt-3 text-[12px] leading-5 text-slate-500">
          Loading the separate emotion layer.
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mt-8 border border-amber-200 bg-amber-50 p-4">
        <div className="text-[11px] uppercase tracking-[0.32em] text-amber-700">
          Emotion estimate unavailable
        </div>
        <p className="mt-3 text-[12px] leading-5 text-amber-900">{error}</p>
      </div>
    );
  }

  if (!analysis) {
    return null;
  }

  return (
    <div className="mt-8 border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-[11px] uppercase tracking-[0.32em] text-slate-500">
            Emotion estimate
          </div>
          <h3 className="mt-3 text-xl leading-6 text-slate-950">{analysis.headline}</h3>
        </div>
        <div className="shrink-0 text-right text-[10px] uppercase tracking-[0.22em] text-slate-400">
          DeepSeek
        </div>
      </div>
      {analysis.overview ? (
        <p className="mt-3 text-[12px] leading-5 text-slate-600">{analysis.overview}</p>
      ) : null}

      {analysis.primary_emotions.length > 0 ? (
        <div className="mt-5 grid gap-3">
          {analysis.primary_emotions.slice(0, 4).map((emotion) => (
            <div key={emotion.label} className="border border-slate-200 p-3">
              <div className="flex items-center justify-between gap-4">
                <div className="text-[11px] uppercase tracking-[0.24em] text-slate-500">
                  {emotion.label}
                </div>
                <div className="text-[11px] uppercase tracking-[0.2em]" style={{ color: activityColor(emotion.intensity) }}>
                  {Math.round(clamp01(emotion.intensity) * 100)}%
                </div>
              </div>
              <div className="mt-3 h-px bg-slate-200">
                <div
                  className="h-px"
                  style={{
                    width: `${clamp01(emotion.intensity) * 100}%`,
                    background: activityGradient(),
                  }}
                />
              </div>
              <p className="mt-3 text-[12px] leading-5 text-slate-500">{emotion.evidence}</p>
            </div>
          ))}
        </div>
      ) : null}

      {analysis.emotional_arc.length > 0 ? (
        <div className="mt-5 border-t border-slate-200 pt-4">
          <div className="text-[10px] uppercase tracking-[0.28em] text-slate-400">
            Emotional arc
          </div>
          <div className="mt-3 space-y-3">
            {analysis.emotional_arc.map((point) => (
              <p key={`${point.phase}-${point.emotion}`} className="text-[12px] leading-5 text-slate-600">
                <span className="uppercase tracking-[0.18em] text-slate-400">{point.phase}</span>
                {" / "}
                <span className="text-slate-950">{point.emotion}</span>
                {" - "}
                {point.explanation}
              </p>
            ))}
          </div>
        </div>
      ) : null}

      {analysis.creative_notes.length > 0 ? (
        <div className="mt-5 border-t border-slate-200 pt-4">
          <div className="text-[10px] uppercase tracking-[0.28em] text-slate-400">
            Creative notes
          </div>
          <div className="mt-3 space-y-2">
            {analysis.creative_notes.slice(0, 3).map((note) => (
              <p key={note} className="text-[12px] leading-5 text-slate-600">{note}</p>
            ))}
          </div>
        </div>
      ) : null}

      {analysis.cautions.length > 0 ? (
        <p className="mt-5 border-t border-slate-200 pt-4 text-[11px] leading-5 text-slate-400">
          {analysis.cautions[0]}
        </p>
      ) : null}
    </div>
  );
}

function clamp01(value: number) {
  return Math.max(0, Math.min(value, 1));
}

function activityGradient() {
  return "linear-gradient(90deg,#f3f5f8 0%,#fffce9 34%,#fff45d 58%,#ff9529 82%,#ff4d16 100%)";
}

function activityColor(fraction: number) {
  const value = Math.max(0, Math.min(fraction, 1));
  if (value >= 0.82) {
    return "#ff4d16";
  }
  if (value >= 0.58) {
    return "#ff9529";
  }
  if (value >= 0.32) {
    return "#d4ac00";
  }
  return "#94a3b8";
}
