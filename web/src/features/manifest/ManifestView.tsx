import { Clock, Cpu, Download, FileCheck2, ShieldAlert, ShieldCheck } from "lucide-react";
import { useBlastGraphStore } from "../../app/store";
import type { EngineExecutionStatus } from "../../shared/types/reportSchema";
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

function EngineStatusPill({ status }: { status: EngineExecutionStatus }) {
  const tone =
    status === "EVALUATED"
      ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-400"
      : status === "FAILED"
        ? "border-rose-500/40 bg-rose-500/10 text-rose-400"
        : "border-slate-500/40 bg-slate-500/10 text-slate-400";
  return (
    <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${tone}`}>
      {status}
    </span>
  );
}

export function ManifestView() {
  const bundle = useBlastGraphStore((s) => s.bundle);
  const importedHashStatus = useBlastGraphStore((s) => s.importedHashStatus);
  const importedStatusNote = useBlastGraphStore((s) => s.importedStatusNote);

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
    <div className="h-full space-y-6 overflow-y-auto p-6">
      <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-5 w-5 text-cyan-400" />
            <div>
              <h2 className="text-sm font-bold">Cryptographic Provenance Manifest</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Canonicalization: {manifest.canonicalization} | Core v{manifest.core_version} | Schema v
                {manifest.report_schema_version}
                {report.metadata.rule_registry_version
                  ? ` | Rules v${report.metadata.rule_registry_version}`
                  : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadTextFile("report.json", JSON.stringify(report, null, 2))}
              className="flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" /> report.json
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile("manifest.json", JSON.stringify(manifest, null, 2))}
              className="flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" /> manifest.json
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile("report-summary.json", JSON.stringify(summary, null, 2))
              }
              className="flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" /> report-summary.json
            </button>
          </div>
        </div>

        {importedStatusNote && (
          <div
            className={`mt-3 flex items-center gap-2 rounded border px-3 py-2 text-xs ${
              importedHashStatus === "VERIFIED"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                : importedHashStatus === "HASH_MISMATCH"
                  ? "border-rose-500/40 bg-rose-500/10 text-rose-400"
                  : "border-amber-500/40 bg-amber-500/10 text-amber-400"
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

        <div className="mt-4 grid gap-3 font-mono text-xs md:grid-cols-2">
          <div className="rounded border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[10px] text-slate-500 uppercase">Input Plan SHA-256</div>
            <div className="mt-1 break-all text-cyan-400">{manifest.input_sha256}</div>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[10px] text-slate-500 uppercase">Canonical Report SHA-256</div>
            <div className="mt-1 break-all text-emerald-400">{manifest.report_sha256}</div>
          </div>
        </div>

        <p className="mt-3 rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
          <strong>Checksum Scope:</strong> {manifest.checksum_scope}
          {manifest.hashed_payload_excludes && (
            <span className="mt-1 block font-mono text-[11px] text-slate-400">
              Non-hashed fields excluded for determinism:{" "}
              {manifest.hashed_payload_excludes.join(", ")}
            </span>
          )}
        </p>
      </section>

      {/* Explicit 7-Engine Execution Statuses */}
      {engineStatuses.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center gap-2">
            <Cpu className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-bold">Engine Execution Applicability &amp; Status</h3>
          </div>
          <div className="grid gap-2.5 md:grid-cols-2">
            {engineStatuses.map(([key, entry]) => (
              <div
                key={key}
                className="rounded border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {entry.engine}
                  </span>
                  <EngineStatusPill status={entry.status} />
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {entry.reason}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Genuine Per-Engine Measured Timings */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center gap-2">
          <Clock className="h-4 w-4 text-cyan-400" />
          <h3 className="text-sm font-bold">Measured Per-Engine Execution Timings (Non-Hashed)</h3>
        </div>
        {Object.keys(timings).length === 0 ? (
          <p className="text-xs text-slate-500">
            No runtime timings recorded (e.g., imported report without timing metadata).
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {ENGINE_TIMING_LABELS.map((item) => {
              const val = timings[item.key];
              return (
                <div
                  key={item.key}
                  className="rounded border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="text-[11px] text-slate-500">{item.label}</div>
                  <div className="mt-1 font-mono text-sm font-bold text-cyan-400 tabular-nums">
                    {typeof val === "number" ? `${val.toFixed(3)} ms` : "n/a"}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
