import { Clock, Cpu, Download, FileCheck2, FileCode2, Info, ShieldAlert, ShieldCheck } from "lucide-react";
import { useBlastGraphStore } from "../../app/store";
import { EngineStatusBadge, ForensicCodeBlock } from "../../shared/components/ObsidianPrimitives";
import { StagePipelinePanel } from "../../shared/components/StagePipelinePanel";
import { buildStandaloneHtmlReport } from "../../shared/utils/htmlReportExport";
import { downloadTextFile } from "../../shared/utils/reportVerification";

const ENGINE_TIMING_LABELS: { key: string; label: string }[] = [
  { key: "compiler_ms", label: "Engine 1: Terraform Compiler" },
  { key: "iam_ms", label: "Engine 2: IAM Governance" },
  { key: "vpc_ms", label: "Engine 3: VPC Reachability" },
  { key: "graph_ms", label: "Engine 4: Attack Graph" },
  { key: "remediation_ms", label: "Engine 5: Remediation Solver" },
  { key: "detection_ms", label: "Engine 6: Detection Coverage" },
  { key: "evidence_ms", label: "Engine 7: Evidence & RFC 8785" },
  { key: "total_ms", label: "Total Pipeline" },
];

export function ManifestView() {
  const bundle = useBlastGraphStore((s) => s.bundle);
  const artifactName = useBlastGraphStore((s) => s.artifactName);
  const importedHashStatus = useBlastGraphStore((s) => s.importedHashStatus);
  const importedStatusNote = useBlastGraphStore((s) => s.importedStatusNote);
  const pipelineStages = useBlastGraphStore((s) => s.pipelineStages);
  const pushToast = useBlastGraphStore((s) => s.pushToast);

  if (!bundle) return null;
  const { report, manifest, summary } = bundle;
  const timings =
    report.metadata?.engine_timings_ms ??
    manifest.runtime_diagnostics?.engine_timings_ms ??
    bundle.runtime_diagnostics?.engine_timings_ms ??
    bundle.timings_ms ??
    report.metadata?.timings_ms ??
    {};
  const engineStatuses = Object.entries(report.engine_statuses ?? {});

  return (
    <div className="obsidian-canvas-grid h-full space-y-6 overflow-y-auto p-4 sm:p-6">
      <section className="obsidian-panel rounded-lg border p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
            <div>
              <h2 className="text-sm font-bold">Cryptographic Provenance Manifest</h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Canonicalization: {manifest.canonicalization} | Core v{manifest.core_version} | Schema v
                {manifest.report_schema_version}
                {report.metadata.rule_registry_version
                  ? ` | Rules v${report.metadata.rule_registry_version}`
                  : ""}
                {manifest.timestamp ? ` | Generated: ${manifest.timestamp}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                downloadTextFile("report.json", JSON.stringify(report, null, 2));
                pushToast("Downloaded report.json", "success");
              }}
              className="flex min-h-[32px] items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" /> report.json
            </button>
            <button
              type="button"
              onClick={() => {
                downloadTextFile("manifest.json", JSON.stringify(manifest, null, 2));
                pushToast("Downloaded manifest.json", "success");
              }}
              className="flex min-h-[32px] items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" /> manifest.json
            </button>
            <button
              type="button"
              onClick={() => {
                downloadTextFile("report-summary.json", JSON.stringify(summary, null, 2));
                pushToast("Downloaded report-summary.json", "success");
              }}
              className="flex min-h-[32px] items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" /> report-summary.json
            </button>
            <button
              type="button"
              onClick={() => {
                const html = buildStandaloneHtmlReport(bundle, artifactName, importedHashStatus);
                downloadTextFile("blastgraph-report.html", html, "text/html");
                pushToast("Downloaded blastgraph-report.html (sanitized offline report)", "success");
              }}
              className="flex min-h-[32px] items-center gap-1 rounded border border-cyan-600/40 bg-cyan-500/10 px-2.5 py-1 text-xs font-semibold text-cyan-800 hover:bg-cyan-500/20 dark:text-cyan-300"
            >
              <FileCode2 className="h-3.5 w-3.5" /> HTML Report
            </button>
          </div>
        </div>

        {importedStatusNote && (
          <div
            className={`mt-3 flex items-center gap-2 rounded border px-3 py-2 text-xs ${
              importedHashStatus === "VERIFIED"
                ? "border-emerald-600/40 bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-300"
                : importedHashStatus === "HASH_MISMATCH"
                  ? "border-rose-600/40 bg-rose-50 text-rose-900 dark:bg-rose-500/10 dark:text-rose-300"
                  : "border-amber-600/40 bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-300"
            }`}
          >
            {importedHashStatus === "VERIFIED" ? (
              <ShieldCheck className="h-4 w-4 shrink-0" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0" />
            )}
            <span>{importedStatusNote}</span>
          </div>
        )}

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <ForensicCodeBlock
            label="Input Plan SHA-256"
            value={manifest.input_sha256}
            onCopied={(t) => pushToast(t ? "Copied Input SHA-256" : "Copy unavailable", t ? "success" : "warning")}
          />
          <ForensicCodeBlock
            label="Canonical Report SHA-256"
            value={manifest.report_sha256}
            onCopied={(t) => pushToast(t ? "Copied Report SHA-256" : "Copy unavailable", t ? "success" : "warning")}
          />
        </div>

        <p className="mt-3 rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
          <strong>Checksum Scope:</strong> {manifest.checksum_scope}
          {manifest.hashed_payload_excludes && (
            <span className="mt-1 block font-mono text-[11px] text-slate-600 dark:text-slate-400">
              Non-hashed fields excluded for determinism:{" "}
              {manifest.hashed_payload_excludes.join(", ")}
            </span>
          )}
        </p>

        <div className="mt-3 rounded-md border border-sky-600/35 bg-sky-50 p-3 text-xs dark:bg-sky-500/10">
          <div className="flex items-center gap-1.5 font-semibold text-sky-900 dark:text-sky-200">
            <Info className="h-4 w-4 shrink-0" />
            <span>What SHA-256 Proves vs. Does Not Prove</span>
          </div>
          <div className="mt-1.5 grid gap-2 text-[11px] text-sky-950/90 md:grid-cols-2 dark:text-sky-100/90">
            <div>
              <strong>Proves:</strong> Canonical deterministic correspondence between the parsed input plan bytes and this JSON evidence model under BlastGraph v{manifest.core_version}.
            </div>
            <div>
              <strong>Does NOT Prove:</strong> Live AWS account state fidelity, runtime Terraform apply outcomes, or security of attributes marked <code className="font-mono">after_unknown</code>.
            </div>
          </div>
        </div>
      </section>

      {/* Recorded Stage Execution Timeline */}
      {pipelineStages.length > 0 && (
        <StagePipelinePanel
          stages={pipelineStages}
          title="Recorded Analysis Execution Stages"
          subtitle="Observed stage progression and measured durations captured during this analysis run."
        />
      )}

      {/* Explicit 7-Engine Execution Statuses */}
      {engineStatuses.length > 0 && (
        <section className="obsidian-panel rounded-lg border p-5">
          <div className="mb-3 flex items-center gap-2">
            <Cpu className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            <h3 className="text-sm font-bold">Engine Execution Applicability &amp; Status</h3>
          </div>
          <div className="grid gap-2.5 md:grid-cols-2">
            {engineStatuses.map(([key, entry]) => (
              <div
                key={key}
                className="obsidian-card rounded border p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {entry.engine}
                  </span>
                  <EngineStatusBadge status={entry.status} />
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {entry.reason}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Genuine Per-Engine Measured Timings */}
      <section className="obsidian-panel rounded-lg border p-5">
        <div className="mb-3 flex items-center gap-2">
          <Clock className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          <h3 className="text-sm font-bold">Measured Per-Engine Execution Timings (Non-Hashed)</h3>
        </div>
        {Object.keys(timings).length === 0 ? (
          <p className="text-xs text-slate-600 dark:text-slate-400">
            No runtime timings recorded (e.g., imported report without timing metadata).
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(() => {
              const numericMax = Math.max(
                0.001,
                ...ENGINE_TIMING_LABELS.filter((i) => i.key !== "total_ms").map((i) =>
                  typeof timings[i.key] === "number" ? timings[i.key] : 0,
                ),
              );
              return ENGINE_TIMING_LABELS.map((item) => {
                const val = timings[item.key];
                const barPct =
                  item.key === "total_ms"
                    ? 100
                    : typeof val === "number"
                      ? Math.min(100, Math.max(4, Math.round((val / numericMax) * 100)))
                      : 0;
                return (
                  <div
                    key={item.key}
                    className="obsidian-card rounded border p-3"
                  >
                    <div className="text-[11px] text-slate-600 dark:text-slate-400">
                      {item.label}
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-cyan-800 tabular-nums dark:text-cyan-300">
                      {typeof val === "number" ? `${val.toFixed(3)} ms` : "n/a"}
                    </div>
                    {typeof val === "number" && (
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-cyan-600 dark:bg-cyan-400"
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              });
            })()}
          </div>
        )}
      </section>
    </div>
  );
}
