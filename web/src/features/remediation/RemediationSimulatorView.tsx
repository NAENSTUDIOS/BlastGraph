import { AlertTriangle, CheckSquare, RotateCcw, ShieldCheck, Square } from "lucide-react";
import { useBlastGraphStore } from "../../app/store";
import { AttackGraphCanvas } from "../graph/AttackGraphCanvas";

export function RemediationSimulatorView() {
  const bundle = useBlastGraphStore((s) => s.bundle);
  const simulatedBundle = useBlastGraphStore((s) => s.simulatedBundle);
  const selectedControlIds = useBlastGraphStore((s) => s.selectedControlIds);
  const rawPlanBytes = useBlastGraphStore((s) => s.rawPlanBytes);
  const busy = useBlastGraphStore((s) => s.busy);

  const toggleRemediationControl = useBlastGraphStore((s) => s.toggleRemediationControl);
  const resetRemediationControls = useBlastGraphStore((s) => s.resetRemediationControls);

  if (!bundle) return null;

  const activeRem = (simulatedBundle ?? bundle).report.remediation;
  const candidates = bundle.report.remediation.candidates;
  const targetedBefore =
    activeRem.targeted_paths_before?.length ??
    activeRem.broken_path_ids.length + activeRem.residual_path_ids.length;
  const residualTargeted = activeRem.residual_targeted_paths ?? activeRem.residual_path_ids;
  const residualIndet =
    activeRem.residual_indeterminate_paths ??
    activeRem.simulated_graph.paths
      .filter((p) => p.classification === "INDETERMINATE")
      .map((p) => p.path_id);
  const simulatedBlocked = activeRem.simulated_graph.simulated_blocked_edges ?? [];

  const statusTone =
    activeRem.status === "OPTIMAL"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
      : activeRem.status === "APPROXIMATE"
        ? "border-amber-500/40 bg-amber-500/10 text-amber-400"
        : "border-rose-500/40 bg-rose-500/10 text-rose-400";

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      {/* Solver Status + Simulation Banner */}
      <div className="border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded border px-2 py-0.5 font-mono text-xs font-bold ${statusTone}`}>
              SOLVER: {activeRem.status}
            </span>
            <span className="rounded border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-400">
              SCOPE: {activeRem.optimization_scope ?? "CONFIRMED_AND_POTENTIAL_PATHS"}
            </span>
            <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-400">
              SIMULATION ONLY — NO INFRASTRUCTURE MODIFIED
            </span>
          </div>
          {rawPlanBytes && (
            <button
              type="button"
              disabled={busy}
              onClick={resetRemediationControls}
              className="flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Optimal Set</span>
            </button>
          )}
        </div>

        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{activeRem.status_reason}</p>

        {/* Separated Optimization Scope & Residual Accounting KPI Chips */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-6">
          <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[10px] text-slate-500 uppercase">Targeted Before</div>
            <div className="font-mono text-base font-bold text-slate-300">{targetedBefore}</div>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[10px] text-slate-500 uppercase">Paths Broken</div>
            <div className="font-mono text-base font-bold text-emerald-400">
              {activeRem.broken_path_ids.length}
            </div>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[10px] text-slate-500 uppercase">Residual Targeted</div>
            <div
              className={`font-mono text-base font-bold ${
                residualTargeted.length === 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {residualTargeted.length}
            </div>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[10px] text-slate-500 uppercase">Residual Indet.</div>
            <div className="font-mono text-base font-bold text-slate-400">
              {residualIndet.length}
            </div>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[10px] text-slate-500 uppercase">Total Cost Weight</div>
            <div className="font-mono text-base font-bold text-cyan-400">{activeRem.total_cost}</div>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[10px] text-slate-500 uppercase">Re-Sim Verified</div>
            <div className="flex items-center gap-1 font-mono text-sm font-bold text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
              <span>{activeRem.re_simulation_verified ? "YES" : "NO"}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Candidate Toggles + Frozen Layout Graph */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="w-full overflow-y-auto border-b border-slate-200 p-4 lg:w-[400px] lg:border-r lg:border-b-0 dark:border-slate-800">
          <h3 className="mb-3 text-xs font-bold tracking-wider text-slate-500 uppercase">
            Candidate Controls ({candidates.length})
          </h3>
          {candidates.length === 0 ? (
            <div className="rounded border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-400">
              No confirmed or potential attack paths require remediation.
            </div>
          ) : (
            <div className="space-y-3">
              {candidates.map((cand) => {
                const checked = selectedControlIds.includes(cand.control_id);
                return (
                  <div
                    key={cand.control_id}
                    className={`rounded-md border p-3 text-xs transition ${
                      checked
                        ? "border-emerald-500/50 bg-emerald-500/5"
                        : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                    }`}
                  >
                    <button
                      type="button"
                      disabled={!rawPlanBytes || busy}
                      onClick={() => toggleRemediationControl(cand.control_id)}
                      className="flex w-full items-start justify-between gap-2 text-left disabled:opacity-60"
                    >
                      <div className="flex items-start gap-2">
                        {checked ? (
                          <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        ) : (
                          <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        )}
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {cand.title}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                            {cand.control_id}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-400">
                        Cost {cand.cost_weight}
                      </span>
                    </button>

                    <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                      {cand.rationale}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {cand.covered_path_ids.map((pid) => (
                        <span
                          key={pid}
                          className="rounded border border-slate-300 px-1.5 py-0.5 font-mono text-[10px] dark:border-slate-700"
                        >
                          Breaks {pid}
                        </span>
                      ))}
                    </div>
                    <pre className="mt-2 overflow-x-auto rounded bg-slate-950 p-2 font-mono text-[10px] text-emerald-300">
                      {JSON.stringify(cand.simulated_patch, null, 2)}
                    </pre>
                  </div>
                );
              })}
            </div>
          )}

          {residualTargeted.length === 0 && residualIndet.length > 0 && (
            <div className="mt-3 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300">
              <AlertTriangle className="mr-1.5 inline h-3.5 w-3.5" />
              Confirmed &amp; potential paths are cleared, but <strong>{residualIndet.length}</strong>{" "}
              INDETERMINATE path(s) remain from unresolved attributes and are NOT marked safe.
            </div>
          )}

          {simulatedBlocked.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2 text-xs font-bold tracking-wider text-slate-500 uppercase">
                Simulated Blocked Relationships ({simulatedBlocked.length})
              </h3>
              <div className="space-y-2">
                {simulatedBlocked.map((sb) => (
                  <div
                    key={sb.id}
                    className="rounded border border-emerald-500/40 bg-emerald-500/10 p-2.5 font-mono text-[10px]"
                  >
                    <div className="font-bold text-emerald-400">
                      {sb.original_decision} → {sb.simulated_decision} ({sb.applied_control_id})
                    </div>
                    <div className="mt-0.5 break-all text-slate-300">{sb.id}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeRem.limitations.length > 0 && (
            <div className="mt-4 rounded border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-300">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Simulation Caveats</span>
              </div>
              <ul className="mt-1 list-disc space-y-1 pl-4">
                {activeRem.limitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="min-h-[340px] flex-1">
          <AttackGraphCanvas freezeForSimulation />
        </div>
      </div>
    </div>
  );
}
