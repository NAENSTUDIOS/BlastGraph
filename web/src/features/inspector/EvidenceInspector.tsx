import { Tabs } from "radix-ui";
import { AlertOctagon, HelpCircle, Lock, ShieldCheck, X } from "lucide-react";
import { useBlastGraphStore } from "../../app/store";
import {
  ClassificationPill,
  ConfidencePill,
  ForensicCodeBlock,
  SeverityPill,
} from "../../shared/components/ObsidianPrimitives";
import type { DetectionStatus } from "../../shared/types/reportSchema";

function DetectionPill({ status }: { status: DetectionStatus }) {
  const cls =
    status === "COVERED"
      ? "bg-emerald-500/15 text-emerald-800 border-emerald-600/40 dark:text-emerald-300"
      : status === "PARTIAL"
        ? "bg-amber-500/15 text-amber-800 border-amber-600/40 dark:text-amber-300"
        : status === "NOT_COVERED"
          ? "bg-rose-500/15 text-rose-800 border-rose-600/40 dark:text-rose-300"
          : "bg-slate-500/15 text-slate-700 border-slate-500/40 dark:text-slate-300";
  return (
    <span className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${cls}`}>
      {status}
    </span>
  );
}

export function EvidenceInspector() {
  const bundle = useBlastGraphStore((s) => s.bundle);
  const simulatedBundle = useBlastGraphStore((s) => s.simulatedBundle);
  const viewMode = useBlastGraphStore((s) => s.viewMode);
  const selectedEdgeId = useBlastGraphStore((s) => s.selectedEdgeId);
  const selectedNodeId = useBlastGraphStore((s) => s.selectedNodeId);
  const selectedPathId = useBlastGraphStore((s) => s.selectedPathId);
  const selectedFinding = useBlastGraphStore((s) => s.selectedFinding);
  const inspectorTab = useBlastGraphStore((s) => s.inspectorTab);
  const rawPlanBytes = useBlastGraphStore((s) => s.rawPlanBytes);
  const busy = useBlastGraphStore((s) => s.busy);

  const setInspectorTab = useBlastGraphStore((s) => s.setInspectorTab);
  const setViewMode = useBlastGraphStore((s) => s.setViewMode);
  const selectNode = useBlastGraphStore((s) => s.selectNode);
  const selectEdge = useBlastGraphStore((s) => s.selectEdge);
  const selectFinding = useBlastGraphStore((s) => s.selectFinding);
  const resetRemediationControls = useBlastGraphStore((s) => s.resetRemediationControls);
  const pushToast = useBlastGraphStore((s) => s.pushToast);

  if (!bundle) return null;

  const activeEdge =
    bundle.report.graph.edges.find((e) => e.id === selectedEdgeId) ??
    bundle.report.graph.blocked_edges.find((e) => e.id === selectedEdgeId) ??
    null;

  const activeNode = bundle.report.graph.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const activePath = bundle.report.graph.paths.find((p) => p.path_id === selectedPathId) ?? null;

  const activeRem =
    (viewMode === "simulated" && simulatedBundle ? simulatedBundle : bundle).report.remediation;
  const simulatedBlockedRecord =
    activeEdge !== null && viewMode === "simulated"
      ? (activeRem.simulated_graph.simulated_blocked_edges ?? []).find(
          (b) => b.id === activeEdge.id,
        ) ?? null
      : null;

  const isEdgeSeveredInSim =
    activeEdge !== null &&
    viewMode === "simulated" &&
    (simulatedBlockedRecord !== null ||
      (simulatedBundle !== null &&
        !simulatedBundle.report.remediation.simulated_graph.edges.some(
          (e) => e.id === activeEdge.id,
        )));

  const matchedFinding =
    selectedFinding ??
    (activePath
      ? bundle.report.findings.find((f) => f.finding_id.includes(activePath.path_id)) ??
        bundle.report.findings[0]
      : activeNode
        ? bundle.report.findings.find(
            (f) =>
              f.provenance.resource_address === activeNode.resource_address ||
              f.affected_addresses.includes(activeNode.resource_address),
          )
        : null);

  const matchingCandidate =
    activeEdge !== null
      ? bundle.report.remediation.candidates.find((c) =>
          c.target_edge_ids.includes(activeEdge.id),
        ) ?? null
      : bundle.report.remediation.candidates[0] ?? null;

  const detectionRow = activeEdge
    ? bundle.report.detection_matrix.rows.find((r) => r.edge_id === activeEdge.id)
    : bundle.report.detection_matrix.rows[0] ?? null;

  const pointerToCopy =
    activeEdge?.provenance.json_pointer ??
    matchedFinding?.provenance.json_pointer ??
    "/resource_changes";
  const hopProvenance = Array.isArray(matchedFinding?.evidence?.hop_provenance)
    ? (matchedFinding!.evidence.hop_provenance as {
        edge_id: string;
        resource_address: string;
        json_pointer: string;
      }[])
    : [];

  function handleCopiedToast(ptr: string) {
    if (ptr) {
      pushToast(`Copied JSON Pointer: ${ptr}`, "success");
    } else {
      pushToast("Clipboard access unavailable in this context.", "warning");
    }
  }

  return (
    <aside
      aria-label="Evidence Inspector"
      className="obsidian-panel flex max-h-[38vh] w-full shrink-0 flex-col border-t lg:max-h-none lg:w-[380px] lg:border-t-0 lg:border-l"
    >
      {/* Sticky Header */}
      <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800/80">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[11px] font-bold tracking-wider text-slate-600 uppercase dark:text-slate-400">
            Evidence Inspector
          </h2>
          <div className="flex items-center gap-1.5">
            {isEdgeSeveredInSim && (
              <span className="flex items-center gap-1 rounded border border-emerald-600/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                <ShieldCheck className="h-3 w-3" /> SIMULATED_BLOCKED
              </span>
            )}
            {(activeEdge || activeNode || selectedFinding) && (
              <button
                type="button"
                onClick={() => {
                  selectEdge(null);
                  selectNode(null);
                  selectFinding(null);
                }}
                aria-label="Clear selection"
                className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
        <p className="mt-1 truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
          {activeEdge
            ? activeEdge.id
            : activeNode
              ? activeNode.resource_address || activeNode.label
              : matchedFinding
                ? matchedFinding.finding_id
                : activePath
                  ? activePath.path_id
                  : "Select a node, edge, or finding"}
        </p>
      </div>

      <Tabs.Root
        value={inspectorTab}
        onValueChange={(v) => setInspectorTab(v as "why" | "evidence" | "detection")}
        className="flex min-h-0 flex-1 flex-col"
      >
        <Tabs.List className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 text-xs font-medium dark:border-slate-800 dark:bg-[#070B14]">
          <Tabs.Trigger
            value="why"
            className="min-h-[36px] border-b-2 border-transparent py-2 text-slate-600 data-[state=active]:border-cyan-600 data-[state=active]:font-semibold data-[state=active]:text-cyan-800 dark:text-slate-400 dark:data-[state=active]:border-cyan-400 dark:data-[state=active]:text-cyan-300"
          >
            Why?
          </Tabs.Trigger>
          <Tabs.Trigger
            value="evidence"
            className="min-h-[36px] border-b-2 border-transparent py-2 text-slate-600 data-[state=active]:border-cyan-600 data-[state=active]:font-semibold data-[state=active]:text-cyan-800 dark:text-slate-400 dark:data-[state=active]:border-cyan-400 dark:data-[state=active]:text-cyan-300"
          >
            Evidence
          </Tabs.Trigger>
          <Tabs.Trigger
            value="detection"
            className="min-h-[36px] border-b-2 border-transparent py-2 text-slate-600 data-[state=active]:border-cyan-600 data-[state=active]:font-semibold data-[state=active]:text-cyan-800 dark:text-slate-400 dark:data-[state=active]:border-cyan-400 dark:data-[state=active]:text-cyan-300"
          >
            Detection
          </Tabs.Trigger>
        </Tabs.List>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 text-xs">
          <Tabs.Content value="why" className="space-y-4">
            {activeEdge ? (
              <>
                <div className="flex flex-wrap gap-1.5">
                  <ClassificationPill classification={activeEdge.classification} />
                  <ConfidencePill confidence={activeEdge.confidence} />
                  <span className="rounded border border-slate-300 px-1.5 py-0.5 font-mono text-[11px] text-slate-800 dark:border-slate-700 dark:text-slate-200">
                    {simulatedBlockedRecord ? simulatedBlockedRecord.simulated_decision : activeEdge.decision}
                  </span>
                </div>

                {simulatedBlockedRecord && (
                  <div className="rounded-md border border-emerald-600/40 bg-emerald-50 p-3 dark:bg-emerald-500/10">
                    <div className="text-[11px] font-bold text-emerald-800 uppercase dark:text-emerald-300">
                      Simulated Remediation Proof
                    </div>
                    <div className="mt-1 space-y-1 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                      <div>Control: {simulatedBlockedRecord.applied_control_id}</div>
                      <div>
                        Decision: {simulatedBlockedRecord.original_decision} →{" "}
                        {simulatedBlockedRecord.simulated_decision}
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-300">
                      {String(
                        simulatedBlockedRecord.supporting_evidence?.simulated_block_evidence ?? "",
                      )}
                    </p>
                  </div>
                )}

                {/* Tier 1: Plain-English Two-Tier Breakdown */}
                <div className="obsidian-card space-y-2.5 rounded-md border p-3">
                  <div>
                    <div className="text-[10px] font-bold tracking-wider text-cyan-800 uppercase dark:text-cyan-300">
                      What Happened
                    </div>
                    <p className="mt-0.5 leading-relaxed text-slate-800 dark:text-slate-200">
                      {activeEdge.evidence_summary}
                    </p>
                  </div>
                  <div className="border-t border-slate-200 pt-2 dark:border-slate-800">
                    <div className="text-[10px] font-bold tracking-wider text-slate-600 uppercase dark:text-slate-400">
                      Relationship Trace
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                      {activeEdge.source_id} → {activeEdge.target_id} ({activeEdge.relation_type})
                    </p>
                  </div>
                  {matchedFinding?.recommendation && (
                    <div className="border-t border-slate-200 pt-2 dark:border-slate-800">
                      <div className="text-[10px] font-bold tracking-wider text-emerald-800 uppercase dark:text-emerald-300">
                        What To Do Next
                      </div>
                      <p className="mt-0.5 leading-relaxed text-slate-700 dark:text-slate-300">
                        {matchedFinding.recommendation}
                      </p>
                    </div>
                  )}
                </div>

                {matchingCandidate && (
                  <div className="rounded-md border border-emerald-600/35 bg-emerald-500/10 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        {matchingCandidate.control_id} · Cost {matchingCandidate.cost_weight}
                      </span>
                      <span className="font-mono text-[10px] text-emerald-800 dark:text-emerald-300">
                        Breaks {matchingCandidate.covered_path_ids.length} path(s)
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (rawPlanBytes) void resetRemediationControls();
                        setViewMode("simulated");
                      }}
                      className="mt-2 flex w-full items-center justify-center gap-1.5 rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Simulate Optimal Fix</span>
                    </button>
                    <p className="mt-1.5 text-[10px] text-emerald-900/80 dark:text-emerald-200/80">
                      Simulation runs locally in Pyodide — no Terraform or AWS resources are modified.
                    </p>
                  </div>
                )}

                <div>
                  <div className="mb-1.5 text-[10px] font-bold tracking-wider text-slate-600 uppercase dark:text-slate-400">
                    Engine Rule Trace
                  </div>
                  <ul className="space-y-1">
                    {activeEdge.rule_trace.map((rt, i) => (
                      <li
                        key={`${rt}-${i}`}
                        className="obsidian-code rounded px-2 py-1 font-mono text-[11px]"
                      >
                        {rt}
                      </li>
                    ))}
                  </ul>
                </div>

                {activeEdge.assumptions.length > 0 && (
                  <div className="rounded-md border border-sky-600/35 bg-sky-50 p-3 dark:bg-sky-500/10">
                    <div className="flex items-center gap-1.5 font-semibold text-sky-900 dark:text-sky-300">
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>Assumptions / Unknown Caveats</span>
                    </div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-sky-900 dark:text-sky-200">
                      {activeEdge.assumptions.map((a, idx) => (
                        <li key={idx}>{a}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : activeNode ? (
              <div className="space-y-3">
                <div className="obsidian-card space-y-2 rounded-md border p-3">
                  <div className="text-[10px] font-bold tracking-wider text-cyan-800 uppercase dark:text-cyan-300">
                    Selected Infrastructure Node
                  </div>
                  <div className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                    {activeNode.resource_address}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    Resource Type: <code className="font-mono">{activeNode.resource_type}</code>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeNode.is_critical && (
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-800 dark:text-rose-300">
                        CRITICAL ASSET
                      </span>
                    )}
                    {activeNode.unknown && (
                      <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-800 dark:text-sky-300">
                        HAS after_unknown
                      </span>
                    )}
                    {activeNode.sensitive && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                        SENSITIVE REDACTED
                      </span>
                    )}
                  </div>
                </div>
                {activeNode.vpc_id && (
                  <div className="obsidian-card rounded border p-2.5 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                    <div>VPC Boundary: {activeNode.vpc_id}</div>
                    <div>Subnet: {activeNode.subnet_id ?? "none"}</div>
                  </div>
                )}
              </div>
            ) : matchedFinding ? (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  <SeverityPill severity={matchedFinding.severity} />
                  <ConfidencePill confidence={matchedFinding.confidence} />
                  <ClassificationPill classification={matchedFinding.classification} />
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {matchedFinding.title}
                </div>
                <div className="obsidian-card space-y-2.5 rounded-md border p-3">
                  <div>
                    <div className="text-[10px] font-bold tracking-wider text-cyan-800 uppercase dark:text-cyan-300">
                      What Happened &amp; Why It Matters
                    </div>
                    <p className="mt-0.5 leading-relaxed text-slate-700 dark:text-slate-300">
                      {matchedFinding.explanation}
                    </p>
                  </div>
                  <div className="border-t border-slate-200 pt-2 dark:border-slate-800">
                    <div className="text-[10px] font-bold tracking-wider text-emerald-800 uppercase dark:text-emerald-300">
                      Recommendation — What To Do Next
                    </div>
                    <p className="mt-0.5 leading-relaxed text-slate-800 dark:text-slate-200">
                      {matchedFinding.recommendation}
                    </p>
                  </div>
                </div>
                {matchingCandidate && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (rawPlanBytes) void resetRemediationControls();
                      setViewMode("simulated");
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Simulate Optimal Fix · Cost {bundle.report.remediation.total_cost}</span>
                  </button>
                )}
              </div>
            ) : (
              <p className="text-slate-600 dark:text-slate-400">
                Click any edge, node, or finding to inspect its plain-English explanation and proof.
              </p>
            )}
          </Tabs.Content>

          <Tabs.Content value="evidence" className="space-y-4">
            <div>
              {matchedFinding && !activeEdge && (
                <div className="mb-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  Target: {matchedFinding.provenance.resource_address} ({matchedFinding.rule_id})
                </div>
              )}
              <ForensicCodeBlock
                label="Primary RFC 6901 JSON Pointer"
                value={pointerToCopy}
                onCopied={handleCopiedToast}
              />
            </div>

            {hopProvenance.length > 0 && !activeEdge && (
              <div className="obsidian-card rounded-md border p-3">
                <div className="mb-2 text-[10px] font-bold tracking-wider text-slate-600 uppercase dark:text-slate-400">
                  Ordered Supporting Hop Pointers ({hopProvenance.length})
                </div>
                <ul className="space-y-1.5 font-mono text-[11px]">
                  {hopProvenance.map((hp) => (
                    <li key={hp.edge_id} className="obsidian-code rounded p-2">
                      <div className="font-semibold text-slate-100">{hp.resource_address}</div>
                      <div className="mt-0.5 break-all text-cyan-300">{hp.json_pointer}</div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="obsidian-card rounded-md border p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                <Lock className="h-3.5 w-3.5" />
                <span>Redacted Sensitive Paths ({bundle.report.resource_summary.redacted_count})</span>
              </div>
              {bundle.report.resource_summary.redacted_paths.length === 0 ? (
                <p className="mt-1 text-slate-600 dark:text-slate-400">
                  No flagged sensitive attributes redacted.
                </p>
              ) : (
                <ul className="mt-2 space-y-1 font-mono text-[11px]">
                  {bundle.report.resource_summary.redacted_paths.map((rp) => (
                    <li key={rp} className="obsidian-code truncate rounded px-2 py-1 text-amber-300">
                      [REDACTED_SENSITIVE] {rp}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="obsidian-card rounded-md border p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                <AlertOctagon className="h-3.5 w-3.5" />
                <span>after_unknown Attributes ({bundle.report.resource_summary.unknown_count})</span>
              </div>
              {bundle.report.resource_summary.unknown_paths.length === 0 ? (
                <p className="mt-1 text-slate-600 dark:text-slate-400">
                  All modeled attributes had known values.
                </p>
              ) : (
                <ul className="mt-2 space-y-1 font-mono text-[11px]">
                  {bundle.report.resource_summary.unknown_paths.map((up) => (
                    <li key={up} className="obsidian-code truncate rounded px-2 py-1 text-sky-300">
                      [INDETERMINATE] {up}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Tabs.Content>

          <Tabs.Content value="detection" className="space-y-3">
            {!bundle.report.detection_matrix.evaluated && (
              <div className="rounded-md border border-slate-400/40 bg-slate-100 p-3 text-slate-800 dark:bg-slate-500/10 dark:text-slate-200">
                Telemetry fixture omitted — detection is <strong>NOT_EVALUATED</strong> and never
                assumed covered. Upload optional synthetic telemetry JSON on Intake to evaluate
                detection coverage.
              </div>
            )}
            {detectionRow ? (
              <div className="obsidian-card space-y-2 rounded-md border p-3">
                <div className="font-mono text-[11px] font-bold text-slate-900 dark:text-slate-100">
                  {detectionRow.edge_id}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Overall</span>
                  <DetectionPill status={detectionRow.overall_status} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Management Events</span>
                  <DetectionPill status={detectionRow.management_event_status} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Data Events</span>
                  <DetectionPill status={detectionRow.data_event_status} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Required Fields</span>
                  <DetectionPill status={detectionRow.required_fields_status} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Detection Rules</span>
                  <DetectionPill status={detectionRow.rule_status} />
                </div>
                <p className="pt-1 text-[11px] text-slate-700 dark:text-slate-300">
                  {detectionRow.notes}
                </p>
              </div>
            ) : (
              <p className="text-slate-600 dark:text-slate-400">
                No active edges require detection mapping.
              </p>
            )}
          </Tabs.Content>
        </div>
      </Tabs.Root>
    </aside>
  );
}
