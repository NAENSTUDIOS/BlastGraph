import { AlertTriangle, CheckSquare, Info, RotateCcw, ShieldCheck, Square } from "lucide-react";
import { useBlastGraphStore } from "../../app/store";
import { AttackGraphCanvas } from "../graph/AttackGraphCanvas";

function getControlGuidance(controlType: string): {
  operationalImpact: string;
  verificationMethod: string;
} {
  const upper = controlType.toUpperCase();
  if (upper.includes("NACL")) {
    return {
      operationalImpact:
        "Stateless NACL deny rules block matching traffic in one direction regardless of connection state; ensure legitimate return ephemeral ports (1024-65535) are unaffected.",
      verificationMethod:
        "Update aws_network_acl / aws_network_acl_rule in Terraform and re-verify in BlastGraph that both forward and return path checks report BLOCKED.",
    };
  }
  if (upper.includes("PUBIP") || upper.includes("PUBLIC_IP") || upper.includes("EC2")) {
    return {
      operationalImpact:
        "Removing public IP assignment eliminates direct internet access to the instance; operators require VPN, Direct Connect, Bastion/ALB proxy, or AWS Systems Manager Session Manager.",
      verificationMethod:
        "Set associate_public_ip_address = false in Terraform, re-run 'terraform show -json', and verify public entry edges disappear cleanly.",
    };
  }
  if (upper.includes("SECURITY_GROUP") || upper.includes("SSH") || upper.includes("INGRESS")) {
    return {
      operationalImpact:
        "Tightening CIDR ingress blocks direct internet clients on that port; migrate operators to AWS Systems Manager Session Manager or a narrower corporate CIDR first.",
      verificationMethod:
        "Apply SG restriction in Terraform, re-run 'terraform show -json', and verify 0 CONFIRMED_IN_MODEL paths in BlastGraph plus simulated port probe checks.",
    };
  }
  if (upper.includes("IAM") || upper.includes("POLICY") || upper.includes("ROLE")) {
    return {
      operationalImpact:
        "Replacing wildcard actions/resources breaks callers relying on undocumented service permissions; test workloads in staging before enforcing.",
      verificationMethod:
        "Validate policy with IAM Policy Simulator / Access Analyzer and re-run BlastGraph to confirm removal of the CAN_ACCESS / ASSUMES edge.",
    };
  }
  if (upper.includes("S3") || upper.includes("BUCKET")) {
    return {
      operationalImpact:
        "Enabling full S3 Public Access Block rejects any legacy public ACLs or unauthenticated bucket policies.",
      verificationMethod:
        "Confirm all 4 PAB flags equal true in Terraform plan and verify the bucket node loses public entry reachability.",
    };
  }
  return {
    operationalImpact:
      "Review resource consumers and dependent modules before applying this control change in Terraform.",
    verificationMethod:
      "Re-generate Terraform JSON plan after updating HCL and confirm target paths transition to blocked.",
  };
}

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
      ? "border-emerald-600/40 bg-emerald-500/15 text-emerald-800 dark:border-emerald-500/40 dark:text-emerald-300"
      : activeRem.status === "APPROXIMATE"
        ? "border-amber-600/40 bg-amber-500/15 text-amber-800 dark:border-amber-500/40 dark:text-amber-300"
        : "border-rose-600/40 bg-rose-500/15 text-rose-800 dark:border-rose-500/40 dark:text-rose-300";

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      {/* Solver Status + Simulation Banner */}
      <div className="border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded border px-2 py-0.5 font-mono text-xs font-bold ${statusTone}`}>
              SOLVER: {activeRem.status}
            </span>
            <span className="rounded border border-cyan-600/40 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-cyan-800 dark:border-cyan-500/40 dark:text-cyan-300">
              SCOPE: {activeRem.optimization_scope ?? "CONFIRMED_AND_POTENTIAL_PATHS"}
            </span>
            <span className="rounded border border-amber-600/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-900 dark:text-amber-300">
              SIMULATION ONLY — NO INFRASTRUCTURE MODIFIED
            </span>
          </div>
          {rawPlanBytes && (
            <button
              type="button"
              disabled={busy}
              onClick={resetRemediationControls}
              className="flex min-h-[32px] items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Optimal Set</span>
            </button>
          )}
        </div>

        <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{activeRem.status_reason}</p>

        {!rawPlanBytes && (
          <div className="mt-2 flex items-start gap-2 rounded border border-cyan-600/30 bg-cyan-50/70 px-3 py-2 text-xs text-slate-800 dark:border-cyan-500/30 dark:bg-slate-950 dark:text-slate-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-400" />
            <span>
              <strong>Read-Only Imported Report:</strong> Interactive control toggles are disabled
              because only JSON output was imported (not raw Terraform plan bytes). Upload the source{" "}
              <code className="font-mono">plan.json</code> on Intake to test alternative control
              combinations live.
            </span>
          </div>
        )}

        {/* Separated Optimization Scope & Residual Accounting KPI Chips */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-6">
          <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[11px] text-slate-600 uppercase dark:text-slate-400">
              Targeted Before
            </div>
            <div className="font-mono text-base font-bold text-slate-900 dark:text-slate-200">
              {targetedBefore}
            </div>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[11px] text-slate-600 uppercase dark:text-slate-400">
              Paths Broken
            </div>
            <div className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400">
              {activeRem.broken_path_ids.length}
            </div>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[11px] text-slate-600 uppercase dark:text-slate-400">
              Residual Targeted
            </div>
            <div
              className={`font-mono text-base font-bold ${
                residualTargeted.length === 0
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-rose-700 dark:text-rose-400"
              }`}
            >
              {residualTargeted.length}
            </div>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[11px] text-slate-600 uppercase dark:text-slate-400">
              Residual Indet.
            </div>
            <div className="font-mono text-base font-bold text-slate-700 dark:text-slate-300">
              {residualIndet.length}
            </div>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[11px] text-slate-600 uppercase dark:text-slate-400">
              Total Cost Weight
            </div>
            <div className="font-mono text-base font-bold text-cyan-700 dark:text-cyan-400">
              {activeRem.total_cost}
            </div>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[11px] text-slate-600 uppercase dark:text-slate-400">
              Re-Sim Verified
            </div>
            <div className="flex items-center gap-1 font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
              <span>{activeRem.re_simulation_verified ? "YES" : "NO"}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Candidate Toggles + Frozen Layout Graph */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="w-full shrink-0 overflow-y-auto border-b border-slate-200 p-4 lg:w-[320px] lg:border-r lg:border-b-0 xl:w-[340px] dark:border-slate-800">
          <h3 className="mb-3 text-xs font-bold tracking-wider text-slate-600 uppercase dark:text-slate-400">
            Candidate Controls ({candidates.length})
          </h3>
          {candidates.length === 0 ? (
            <div className="rounded border border-emerald-600/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300">
              No confirmed or potential attack paths require remediation.
            </div>
          ) : (
            <div className="space-y-3">
              {candidates.map((cand) => {
                const checked = selectedControlIds.includes(cand.control_id);
                const guidance = getControlGuidance(cand.control_type);
                return (
                  <div
                    key={cand.control_id}
                    className={`rounded-md border p-3 text-xs transition ${
                      checked
                        ? "border-emerald-600/50 bg-emerald-50/70 dark:bg-emerald-500/5"
                        : "border-slate-300 bg-white dark:border-slate-800 dark:bg-slate-900"
                    }`}
                  >
                    <button
                      type="button"
                      disabled={!rawPlanBytes || busy}
                      title={
                        !rawPlanBytes
                          ? "Load raw Terraform plan JSON on Intake to toggle simulated controls"
                          : `Toggle ${cand.title}`
                      }
                      onClick={() => toggleRemediationControl(cand.control_id)}
                      className="flex min-h-[32px] w-full items-start justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-65"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2">
                        {checked ? (
                          <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                        ) : (
                          <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {cand.title}
                          </div>
                          <div className="mt-0.5 break-all font-mono text-[10px] text-slate-600 dark:text-slate-400">
                            {cand.control_id}
                          </div>
                          <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            Target: {cand.target_resource}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 whitespace-nowrap rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-cyan-800 dark:text-cyan-300">
                        Cost {cand.cost_weight}
                      </span>
                    </button>

                    <p className="mt-2 text-xs text-slate-700 dark:text-slate-300">
                      {cand.rationale}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {cand.covered_path_ids.map((pid) => (
                        <span
                          key={pid}
                          className="rounded border border-slate-300 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:text-slate-300"
                        >
                          Breaks {pid}
                        </span>
                      ))}
                    </div>

                    <div className="mt-2.5 space-y-1 rounded border border-slate-200 bg-white/80 p-2 text-[11px] dark:border-slate-800 dark:bg-slate-950/60">
                      <div className="text-slate-700 dark:text-slate-300">
                        <strong>Operational Impact:</strong> {guidance.operationalImpact}
                      </div>
                      <div className="text-slate-700 dark:text-slate-300">
                        <strong>Verification:</strong> {guidance.verificationMethod}
                      </div>
                    </div>

                    <pre className="mt-2 overflow-x-auto rounded border border-slate-300 bg-slate-100 p-2 font-mono text-[11px] text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-emerald-300">
                      {JSON.stringify(cand.simulated_patch, null, 2)}
                    </pre>
                  </div>
                );
              })}
            </div>
          )}

          {residualTargeted.length === 0 && residualIndet.length > 0 && (
            <div className="mt-3 rounded border border-amber-600/40 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              <AlertTriangle className="mr-1.5 inline h-3.5 w-3.5" />
              Confirmed &amp; potential paths are cleared, but <strong>{residualIndet.length}</strong>{" "}
              INDETERMINATE path(s) remain from unresolved attributes and are NOT marked safe.
            </div>
          )}

          {simulatedBlocked.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2 text-xs font-bold tracking-wider text-slate-600 uppercase dark:text-slate-400">
                Simulated Blocked Relationships ({simulatedBlocked.length})
              </h3>
              <p className="mb-2 text-[11px] text-slate-600 dark:text-slate-400">
                Click any green dashed edge in the graph to inspect its simulated block proof in
                Evidence Inspector.
              </p>
              <div className="space-y-2">
                {simulatedBlocked.map((sb) => (
                  <div
                    key={sb.id}
                    className="rounded border border-emerald-600/40 bg-emerald-50/70 p-2.5 font-mono text-[11px] dark:bg-emerald-500/10"
                  >
                    <div className="font-bold text-emerald-800 dark:text-emerald-300">
                      {sb.original_decision} → {sb.simulated_decision} ({sb.applied_control_id})
                    </div>
                    <div className="mt-0.5 break-all text-slate-700 dark:text-slate-300">{sb.id}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeRem.limitations.length > 0 && (
            <div className="mt-4 rounded border border-amber-600/30 bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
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

        <div className="flex min-h-[380px] min-w-0 flex-1 flex-col">
          <AttackGraphCanvas freezeForSimulation />
        </div>
      </div>
    </div>
  );
}
