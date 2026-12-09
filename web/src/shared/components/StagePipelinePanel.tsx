import { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Loader2,
  MinusCircle,
  XCircle,
} from "lucide-react";
import type { AnalysisStageStatus, PipelineStageEvent } from "../../worker/protocol";

interface StagePipelinePanelProps {
  stages: PipelineStageEvent[];
  title?: string;
  subtitle?: string;
}

function StageStatusChip({ status }: { status: AnalysisStageStatus }) {
  const tone =
    status === "COMPLETED"
      ? "border-emerald-600/40 bg-emerald-500/15 text-emerald-800 dark:border-emerald-500/40 dark:text-emerald-300"
      : status === "RUNNING"
        ? "border-cyan-600/40 bg-cyan-500/15 text-cyan-800 dark:border-cyan-500/40 dark:text-cyan-300"
        : status === "FAILED"
          ? "border-rose-600/40 bg-rose-500/15 text-rose-800 dark:border-rose-500/40 dark:text-rose-300"
          : status === "NOT_APPLICABLE" || status === "NOT_EVALUATED"
            ? "border-amber-600/40 bg-amber-500/15 text-amber-800 dark:border-amber-500/40 dark:text-amber-300"
            : "border-slate-400/40 bg-slate-500/10 text-slate-700 dark:border-slate-600 dark:text-slate-300";

  return (
    <span className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${tone}`}>
      {status}
    </span>
  );
}

function StageIcon({ status }: { status: AnalysisStageStatus }) {
  if (status === "COMPLETED") {
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />;
  }
  if (status === "RUNNING") {
    return <Loader2 className="h-4 w-4 shrink-0 animate-spin text-cyan-600 dark:text-cyan-400" />;
  }
  if (status === "FAILED") {
    return <XCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />;
  }
  if (status === "NOT_APPLICABLE" || status === "NOT_EVALUATED") {
    return <MinusCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />;
  }
  return <Clock className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />;
}

export function StagePipelinePanel({
  stages,
  title = "Live Analysis Execution Pipeline",
  subtitle = "Genuine backend stages reported directly by the local Pyodide engine (zero fabricated percentages).",
}: StagePipelinePanelProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  if (stages.length === 0) return null;

  const sorted = [...stages].sort((a, b) => a.order - b.order);
  const doneCount = sorted.filter(
    (s) =>
      s.status === "COMPLETED" ||
      s.status === "NOT_APPLICABLE" ||
      s.status === "NOT_EVALUATED"
  ).length;
  const activeStage = sorted.find((s) => s.status === "RUNNING") ?? null;

  return (
    <section
      aria-label={title}
      aria-live="polite"
      className="rounded-lg border border-slate-300 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs">
          {activeStage && (
            <span className="rounded border border-cyan-600/40 bg-cyan-500/10 px-2 py-0.5 text-cyan-800 dark:text-cyan-300">
              Current: {activeStage.label}
            </span>
          )}
          <span className="rounded border border-slate-300 px-2 py-0.5 text-slate-700 dark:border-slate-700 dark:text-slate-300">
            {doneCount} / {sorted.length} Stages Settled
          </span>
        </div>
      </div>

      <ol className="space-y-2">
        {sorted.map((st) => {
          const isOpen = !!expanded[st.stageId];
          const hasDetails =
            Boolean(st.startedAtIso) ||
            Boolean(st.finishedAtIso) ||
            Boolean(st.error) ||
            (st.metrics && Object.keys(st.metrics).length > 0);

          return (
            <li
              key={st.stageId}
              className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <StageIcon status={st.status} />
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {String(st.order).padStart(2, "0")}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {st.label}
                  </span>
                  <StageStatusChip status={st.status} />
                </div>

                <div className="flex items-center gap-2">
                  {typeof st.durationMs === "number" && (
                    <span className="font-mono text-[11px] text-slate-700 tabular-nums dark:text-slate-300">
                      {st.durationMs.toFixed(3)} ms
                    </span>
                  )}
                  {hasDetails && (
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-label={`Toggle details for ${st.label}`}
                      onClick={() =>
                        setExpanded((prev) => ({ ...prev, [st.stageId]: !prev[st.stageId] }))
                      }
                      className="flex h-6 items-center gap-1 rounded border border-slate-300 px-2 text-[11px] text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {isOpen ? (
                        <ChevronDown className="h-3 w-3" />
                      ) : (
                        <ChevronRight className="h-3 w-3" />
                      )}
                      <span>Details</span>
                    </button>
                  )}
                </div>
              </div>

              {st.summary && (
                <p className="mt-1 pl-6 text-[12px] text-slate-600 dark:text-slate-300">
                  {st.summary}
                </p>
              )}

              {st.error && (
                <p className="mt-1 pl-6 text-[12px] font-medium text-rose-700 dark:text-rose-300">
                  {st.error}
                </p>
              )}

              {isOpen && hasDetails && (
                <div className="mt-2 ml-6 space-y-1.5 border-t border-slate-200 pt-2 font-mono text-[11px] text-slate-600 dark:border-slate-800 dark:text-slate-400">
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {st.startedAtIso && <span>Start: {st.startedAtIso}</span>}
                    {st.finishedAtIso && <span>Finish: {st.finishedAtIso}</span>}
                  </div>
                  {st.metrics && Object.keys(st.metrics).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(st.metrics).map(([mk, mv]) => (
                        <span
                          key={mk}
                          className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          {mk}: {String(mv)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
