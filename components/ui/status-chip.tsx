import type { AnalysisPhase } from "@/lib/store";

const phaseCopy: Record<AnalysisPhase, { label: string; tone: string }> = {
  idle: { label: "Idle", tone: "bg-white/10 text-white/72" },
  connecting: { label: "Connecting", tone: "bg-sky-400/14 text-sky-100" },
  preparing: { label: "Preparing", tone: "bg-cyan-400/14 text-cyan-100" },
  streaming: { label: "Streaming", tone: "bg-amber-400/16 text-amber-100" },
  complete: { label: "Resolved", tone: "bg-emerald-400/16 text-emerald-100" },
  error: { label: "Error", tone: "bg-rose-400/14 text-rose-100" },
};

type StatusChipProps = {
  phase: AnalysisPhase;
  provider: string | null;
  statusText: string;
};

export function StatusChip({ phase, provider, statusText }: StatusChipProps) {
  const copy = phaseCopy[phase];

  return (
    <div className="max-w-md rounded-[26px] border border-white/10 bg-black/35 px-4 py-3 shadow-[0_18px_80px_rgba(0,0,0,0.35)] backdrop-blur-xl">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${copy.tone}`}>{copy.label}</span>
        {provider ? (
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] uppercase tracking-[0.22em] text-white/48">
            {provider}
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-sm leading-6 text-white/62">{statusText}</p>
    </div>
  );
}
