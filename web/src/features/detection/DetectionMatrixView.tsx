import { useBlastGraphStore } from "../../app/store";
import type { DetectionStatus } from "../../shared/types/reportSchema";

function StatusCell({ status }: { status: DetectionStatus }) {
  const tone =
    status === "COVERED"
      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
      : status === "PARTIAL"
        ? "bg-amber-500/15 text-amber-400 border-amber-500/30"
        : status === "NOT_COVERED"
          ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
          : "bg-slate-500/15 text-slate-400 border-slate-500/30";
  return (
    <span
      className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${tone}`}
    >
      {status}
    </span>
  );
}

export function DetectionMatrixView() {
  const bundle = useBlastGraphStore((s) => s.bundle);
  if (!bundle) return null;
  const { report } = bundle;
  const detStatus =
    report.engine_statuses?.detection?.status ??
    report.detection_matrix.status ??
    (report.detection_matrix.evaluated ? "EVALUATED" : "NOT_EVALUATED");
  const badgeTone =
    detStatus === "EVALUATED"
      ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-400"
      : detStatus === "FAILED"
        ? "border-rose-500/40 bg-rose-500/10 text-rose-400"
        : "border-slate-500/40 bg-slate-500/10 text-slate-400";
  const badgeLabel =
    detStatus === "EVALUATED"
      ? "TELEMETRY EVALUATED"
      : detStatus === "FAILED"
        ? "EVALUATION FAILED (MALFORMED FIXTURE)"
        : detStatus === "NOT_APPLICABLE"
          ? "NOT_APPLICABLE (0 EDGES)"
          : "NOT_EVALUATED (NO FIXTURE)";

  return (
    <div className="h-full space-y-6 overflow-y-auto p-6">
      <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold">2D Detection Coverage Matrix</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {report.detection_matrix.status_reason ??
                "Evaluates attack hops against synthetic CloudTrail/FlowLog/Rule telemetry fixtures."}
            </p>
          </div>
          <span className={`rounded border px-2 py-0.5 font-mono text-[11px] font-bold ${badgeTone}`}>
            {badgeLabel}
          </span>
        </div>

        <div className="overflow-x-auto rounded border border-slate-200 dark:border-slate-800">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-100 text-[11px] text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-950">
              <tr>
                <th className="px-3 py-2">Attack Edge / Hop</th>
                <th className="px-3 py-2">Action / Port</th>
                <th className="px-3 py-2">Mgmt Events</th>
                <th className="px-3 py-2">Data Events</th>
                <th className="px-3 py-2">Req. Fields</th>
                <th className="px-3 py-2">Rules</th>
                <th className="px-3 py-2">Overall</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {report.detection_matrix.rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                    No active edges present in this baseline.
                  </td>
                </tr>
              ) : (
                report.detection_matrix.rows.map((row) => (
                  <tr key={row.edge_id}>
                    <td className="px-3 py-2 font-mono text-[11px]">{row.edge_id}</td>
                    <td className="px-3 py-2 font-mono text-[11px] text-cyan-400">
                      {row.action_or_protocol}
                    </td>
                    <td className="px-3 py-2">
                      <StatusCell status={row.management_event_status} />
                    </td>
                    <td className="px-3 py-2">
                      <StatusCell status={row.data_event_status} />
                    </td>
                    <td className="px-3 py-2">
                      <StatusCell status={row.required_fields_status} />
                    </td>
                    <td className="px-3 py-2">
                      <StatusCell status={row.rule_status} />
                    </td>
                    <td className="px-3 py-2">
                      <StatusCell status={row.overall_status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
