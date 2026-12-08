import { useState } from "react";
import { Tabs } from "radix-ui";
import {
  AlertOctagon,
  Check,
  Copy,
  HelpCircle,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { useBlastGraphStore } from "../../app/store";
import type {
  Classification,
  Confidence,
  DetectionStatus,
  Severity,
} from "../../shared/types/reportSchema";

function SeverityBadge({ severity }: { severity: Severity }) {
  const styles: Record<Severity, string> = {
    CRITICAL: "bg-rose-500/15 text-rose-500 border-rose-500/40",
    HIGH: "bg-orange-500/15 text-orange-400 border-orange-500/40",
    MEDIUM: "bg-amber-500/15 text-amber-400 border-amber-500/40",
    LOW: "bg-sky-500/15 text-sky-400 border-sky-500/40",
    INFO: "bg-slate-500/15 text-slate-400 border-slate-500/40",
  };
  return (
    <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${styles[severity]}`}>
      SEV: {severity}
    </span>
  );
}

function ConfidenceBadge({ confidence }: { confidence: Confidence }) {
  return (
    <span className="rounded border border-indigo-500/40 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-400">
      CONF: {confidence}
    </span>
  );
}

function ClassificationBadge({ classification }: { classification: Classification }) {
  const cls =
    classification === "CONFIRMED_IN_MODEL"
      ? "border-rose-500/50 bg-rose-500/10 text-rose-400"
      : classification === "POTENTIAL"
        ? "border-amber-500/50 bg-amber-500/10 text-amber-400"
        : "border-slate-500/50 bg-slate-500/10 text-slate-400";
  return (
    <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${cls}`}>
      {classification}
    </span>
  );
}

function DetectionPill({ status }: { status: DetectionStatus }) {
  const cls =
    status === "COVERED"
      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/40"
      : status === "PARTIAL"
        ? "bg-amber-500/15 text-amber-400 border-amber-500/40"
        : status === "NOT_COVERED"
          ? "bg-rose-500/15 text-rose-400 border-rose-500/40"
          : "bg-slate-500/15 text-slate-400 border-slate-500/40";
  return (
    <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${cls}`}>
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
  const setInspectorTab = useBlastGraphStore((s) => s.setInspectorTab);
  const [copiedPtr, setCopiedPtr] = useState<string | null>(null);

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
          (b) => b.id === activeEdge.id
        ) ?? null
      : null;

  const isEdgeSeveredInSim =
    activeEdge !== null &&
    viewMode === "simulated" &&
    (simulatedBlockedRecord !== null ||
      (simulatedBundle !== null &&
        !simulatedBundle.report.remediation.simulated_graph.edges.some(
          (e) => e.id === activeEdge.id
        )));

  const detectionRow = activeEdge
    ? bundle.report.detection_matrix.rows.find((r) => r.edge_id === activeEdge.id)
    : bundle.report.detection_matrix.rows[0] ?? null;

  const pointerToCopy =
    activeEdge?.provenance.json_pointer ??
    selectedFinding?.provenance.json_pointer ??
    "/resource_changes";
  const hopProvenance =
    Array.isArray(selectedFinding?.evidence?.hop_provenance)
      ? (selectedFinding!.evidence.hop_provenance as {
          edge_id: string;
          resource_address: string;
          json_pointer: string;
        }[])
      : [];

  async function handleCopyPointer(ptr: string) {
    try {
      await navigator.clipboard.writeText(ptr);
      setCopiedPtr(ptr);
      setTimeout(() => setCopiedPtr(null), 1600);
    } catch {
      setCopiedPtr(null);
    }
  }

  return (
    <aside
      aria-label="Evidence Inspector"
      className="flex max-h-[42vh] w-full shrink-0 flex-col border-t border-slate-200 bg-white lg:max-h-none lg:w-[390px] lg:border-t-0 lg:border-l dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
            Evidence Inspector
          </h2>
          {isEdgeSeveredInSim && (
            <span className="flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-400">
              <ShieldCheck className="h-3 w-3" /> SIMULATED_BLOCKED
            </span>
          )}
        </div>
        <p className="mt-1 truncate font-mono text-xs text-slate-800 dark:text-slate-200">
          {activeEdge
            ? activeEdge.id
            : activeNode
              ? activeNode.label
              : selectedFinding
                ? selectedFinding.finding_id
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
        <Tabs.List className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 text-xs font-medium dark:border-slate-800 dark:bg-slate-950/60">
          <Tabs.Trigger
            value="why"
            className="border-b-2 border-transparent py-2.5 text-slate-500 data-[state=active]:border-cyan-500 data-[state=active]:text-cyan-500"
          >
            Why?
          </Tabs.Trigger>
          <Tabs.Trigger
            value="evidence"
            className="border-b-2 border-transparent py-2.5 text-slate-500 data-[state=active]:border-cyan-500 data-[state=active]:text-cyan-500"
          >
            Evidence
          </Tabs.Trigger>
          <Tabs.Trigger
            value="detection"
            className="border-b-2 border-transparent py-2.5 text-slate-500 data-[state=active]:border-cyan-500 data-[state=active]:text-cyan-500"
          >
            Detection
          </Tabs.Trigger>
        </Tabs.List>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 text-xs">
          <Tabs.Content value="why" className="space-y-4">
            {activeEdge ? (
              <>
                <div className="flex flex-wrap gap-1.5">
                  <ClassificationBadge classification={activeEdge.classification} />
                  <ConfidenceBadge confidence={activeEdge.confidence} />
                  <span className="rounded border border-slate-300 px-1.5 py-0.5 font-mono text-[10px] dark:border-slate-700">
                    {simulatedBlockedRecord ? simulatedBlockedRecord.simulated_decision : activeEdge.decision}
                  </span>
                </div>

                {simulatedBlockedRecord && (
                  <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3">
                    <div className="text-[11px] font-bold text-emerald-500 uppercase">
                      Simulated Remediation Proof
                    </div>
                    <div className="mt-1 space-y-1 font-mono text-[11px] text-slate-700 dark:text-slate-200">
                      <div>Control: {simulatedBlockedRecord.applied_control_id}</div>
                      <div>
                        Decision: {simulatedBlockedRecord.original_decision} →{" "}
                        {simulatedBlockedRecord.simulated_decision}
                      </div>
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                      {String(
                        simulatedBlockedRecord.supporting_evidence?.simulated_block_evidence ?? ""
                      )}
                    </p>
                  </div>
                )}

                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">
                    Decision Explanation
                  </div>
                  <p className="mt-1 leading-relaxed text-slate-800 dark:text-slate-200">
                    {activeEdge.evidence_summary}
                  </p>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-slate-500 uppercase">
                    Engine Rule Trace
                  </div>
                  <ul className="space-y-1">
                    {activeEdge.rule_trace.map((rt, i) => (
                      <li
                        key={`${rt}-${i}`}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] dark:border-slate-800 dark:bg-slate-950"
                      >
                        {rt}
                      </li>
                    ))}
                  </ul>
                </div>

                {activeEdge.assumptions.length > 0 && (
                  <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3">
                    <div className="flex items-center gap-1.5 font-semibold text-amber-400">
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>Assumptions / Unknown Caveats</span>
                    </div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-amber-200/90">
                      {activeEdge.assumptions.map((a, idx) => (
                        <li key={idx}>{a}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : activeNode ? (
              <div className="space-y-3">
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <div className="font-mono text-xs font-bold text-cyan-400">
                    {activeNode.resource_type}
                  </div>
                  <div className="mt-1 font-mono text-xs">{activeNode.resource_address}</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {activeNode.is_critical && (
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-400">
                        CRITICAL ASSET
                      </span>
                    )}
                    {activeNode.unknown && (
                      <span className="rounded bg-slate-500/20 px-1.5 py-0.5 text-[10px] text-slate-300">
                        HAS after_unknown
                      </span>
                    )}
                    {activeNode.sensitive && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-400">
                        SENSITIVE REDACTED
                      </span>
                    )}
                  </div>
                </div>
                {activeNode.vpc_id && (
                  <div className="rounded border border-slate-200 p-2.5 font-mono text-[11px] dark:border-slate-800">
                    <div>VPC: {activeNode.vpc_id}</div>
                    <div>Subnet: {activeNode.subnet_id ?? "none"}</div>
                  </div>
                )}
              </div>
            ) : selectedFinding ? (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  <SeverityBadge severity={selectedFinding.severity} />
                  <ConfidenceBadge confidence={selectedFinding.confidence} />
                  <ClassificationBadge classification={selectedFinding.classification} />
                </div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {selectedFinding.title}
                </div>
                <p className="leading-relaxed text-slate-600 dark:text-slate-300">
                  {selectedFinding.explanation}
                </p>
                <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-200">
                  <div className="font-semibold text-emerald-400">Recommendation</div>
                  <p className="mt-1">{selectedFinding.recommendation}</p>
                </div>
              </div>
            ) : (
              <p className="text-slate-500">Click any edge, node, or finding to inspect its proof.</p>
            )}
          </Tabs.Content>

          <Tabs.Content value="evidence" className="space-y-4">
            <div>
              <div className="mb-1 text-[11px] font-semibold text-slate-500 uppercase">
                Primary Resource Address &amp; RFC 6901 JSON Pointer
              </div>
              {selectedFinding && !activeEdge && (
                <div className="mb-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  Target: {selectedFinding.provenance.resource_address} ({selectedFinding.rule_id})
                </div>
              )}
              <div className="flex items-start justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-950">
                <code className="break-all text-[11px] text-cyan-600 dark:text-cyan-400">
                  {pointerToCopy}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopyPointer(pointerToCopy)}
                  aria-label="Copy JSON Pointer"
                  className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  title="Copy JSON Pointer"
                >
                  {copiedPtr === pointerToCopy ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {hopProvenance.length > 0 && !activeEdge && (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="mb-1.5 text-[11px] font-semibold text-slate-500 uppercase">
                  Complete Path Supporting Pointers ({hopProvenance.length})
                </div>
                <ul className="space-y-1.5 font-mono text-[10px]">
                  {hopProvenance.map((hp) => (
                    <li
                      key={hp.edge_id}
                      className="rounded border border-slate-200 p-1.5 dark:border-slate-800"
                    >
                      <div className="font-semibold text-slate-700 dark:text-slate-200">
                        {hp.resource_address}
                      </div>
                      <div className="break-all text-cyan-600 dark:text-cyan-400">
                        {hp.json_pointer}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-400">
                <Lock className="h-3.5 w-3.5" />
                <span>Redacted Sensitive Paths ({bundle.report.resource_summary.redacted_count})</span>
              </div>
              {bundle.report.resource_summary.redacted_paths.length === 0 ? (
                <p className="mt-1 text-slate-500">No flagged sensitive attributes redacted.</p>
              ) : (
                <ul className="mt-2 space-y-1 font-mono text-[10px] text-slate-400">
                  {bundle.report.resource_summary.redacted_paths.map((rp) => (
                    <li key={rp} className="truncate">
                      [REDACTED] {rp}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                <AlertOctagon className="h-3.5 w-3.5" />
                <span>after_unknown Attributes ({bundle.report.resource_summary.unknown_count})</span>
              </div>
              {bundle.report.resource_summary.unknown_paths.length === 0 ? (
                <p className="mt-1 text-slate-500">All modeled attributes had known values.</p>
              ) : (
                <ul className="mt-2 space-y-1 font-mono text-[10px] text-slate-400">
                  {bundle.report.resource_summary.unknown_paths.map((up) => (
                    <li key={up} className="truncate">
                      [INDETERMINATE] {up}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Tabs.Content>

          <Tabs.Content value="detection" className="space-y-3">
            {!bundle.report.detection_matrix.evaluated && (
              <div className="rounded-md border border-slate-500/40 bg-slate-500/10 p-3 text-slate-300">
                Telemetry fixture omitted — detection is <strong>NOT_EVALUATED</strong> and never
                assumed covered.
              </div>
            )}
            {detectionRow ? (
              <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="font-mono text-[11px] font-bold">{detectionRow.edge_id}</div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Overall</span>
                  <DetectionPill status={detectionRow.overall_status} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Management Events</span>
                  <DetectionPill status={detectionRow.management_event_status} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Data Events</span>
                  <DetectionPill status={detectionRow.data_event_status} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Required Fields</span>
                  <DetectionPill status={detectionRow.required_fields_status} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Detection Rules</span>
                  <DetectionPill status={detectionRow.rule_status} />
                </div>
                <p className="pt-1 text-[11px] text-slate-400">{detectionRow.notes}</p>
              </div>
            ) : (
              <p className="text-slate-500">No active edges require detection mapping.</p>
            )}
          </Tabs.Content>
        </div>
      </Tabs.Root>
    </aside>
  );
}
