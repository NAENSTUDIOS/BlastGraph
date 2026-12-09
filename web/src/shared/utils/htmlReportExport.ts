import type { AnalysisBundle } from "../types/reportSchema";

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildStandaloneHtmlReport(
  bundle: AnalysisBundle,
  artifactName: string,
  hashStatus: string
): string {
  const { report, manifest, summary } = bundle;
  const confirmed =
    summary.confirmed_path_count ??
    report.graph.paths.filter((p) => p.classification === "CONFIRMED_IN_MODEL").length;
  const potential =
    summary.potential_path_count ??
    report.graph.paths.filter((p) => p.classification === "POTENTIAL").length;
  const indeterminate =
    summary.indeterminate_path_count ??
    report.graph.paths.filter((p) => p.classification === "INDETERMINATE").length;
  const timings =
    report.metadata?.engine_timings_ms ??
    manifest.runtime_diagnostics?.engine_timings_ms ??
    bundle.timings_ms ??
    {};

  const findingsRows =
    report.findings.length === 0
      ? `<tr><td colspan="6">Zero security findings identified in modeled baseline.</td></tr>`
      : report.findings
          .map(
            (f) => `<tr>
<td><code>${escapeHtml(f.rule_id)}</code><br><small>${escapeHtml(f.finding_id)}</small></td>
<td><strong>${escapeHtml(f.severity)}</strong></td>
<td>${escapeHtml(f.confidence)}</td>
<td><code>${escapeHtml(f.classification)}</code></td>
<td><strong>${escapeHtml(f.title)}</strong><br><small>${escapeHtml(f.provenance.resource_address)} — <code>${escapeHtml(f.provenance.json_pointer)}</code></small><br><p>${escapeHtml(f.explanation)}</p></td>
<td>${escapeHtml(f.recommendation)}</td>
</tr>`
          )
          .join("\n");

  const pathRows =
    report.graph.paths.length === 0
      ? `<tr><td colspan="4">Zero attack paths identified.</td></tr>`
      : report.graph.paths
          .map(
            (p) => `<tr>
<td><code>${escapeHtml(p.path_id)}</code></td>
<td><code>${escapeHtml(p.classification)}</code></td>
<td>${escapeHtml(p.confidence)}</td>
<td><code>${escapeHtml(p.summary)}</code></td>
</tr>`
          )
          .join("\n");

  const engineRows = Object.entries(report.engine_statuses ?? {})
    .map(
      ([k, v]) => `<tr>
<td>${escapeHtml(v.engine || k)}</td>
<td><code>${escapeHtml(v.status)}</code></td>
<td>${escapeHtml(v.evaluated_items_count)}</td>
<td>${escapeHtml(v.reason)}</td>
</tr>`
    )
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>BlastGraph Evidence Report — ${escapeHtml(artifactName)}</title>
<style>
  :root { color-scheme: dark light; }
  body { font-family: system-ui, -apple-system, Segoe UI, sans-serif; margin: 24px auto; max-width: 1120px; padding: 0 16px; line-height: 1.5; color: #0f172a; background: #f8fafc; }
  h1, h2 { color: #0f172a; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; }
  .meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin: 16px 0; }
  .card { background: #ffffff; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; }
  .label { font-size: 11px; text-transform: uppercase; color: #475569; font-weight: 700; }
  .val { font-family: ui-monospace, monospace; font-size: 13px; margin-top: 4px; word-break: break-all; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0 24px; background: #ffffff; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }
  th { background: #e2e8f0; font-size: 11px; text-transform: uppercase; }
  code { font-family: ui-monospace, monospace; font-size: 12px; background: #f1f5f9; padding: 1px 4px; border-radius: 3px; }
  .notice { border-left: 4px solid #b45309; background: #fef3c7; color: #78350f; padding: 10px 14px; margin: 12px 0; font-size: 13px; }
</style>
</head>
<body>
  <h1>NAENSTUDIOS BlastGraph — Sanitized Evidence Report</h1>
  <div class="notice">
    <strong>Operating Mode:</strong> ${escapeHtml(report.metadata.mode)} |
    <strong>Non-Exhaustive Redaction:</strong> ${escapeHtml(report.metadata.non_exhaustive_redaction_notice)} |
    <strong>Remediation Notice:</strong> SIMULATION ONLY — NO INFRASTRUCTURE MODIFIED (simulated remediation reflects static model checks only).
  </div>

  <div class="meta">
    <div class="card"><div class="label">Artifact</div><div class="val">${escapeHtml(artifactName)}</div></div>
    <div class="card"><div class="label">Generated Timestamp (UTC)</div><div class="val">${escapeHtml(manifest.timestamp)}</div></div>
    <div class="card"><div class="label">Canonical Report SHA-256 (${escapeHtml(manifest.canonicalization)})</div><div class="val">${escapeHtml(manifest.report_sha256)}</div></div>
    <div class="card"><div class="label">Input Plan SHA-256</div><div class="val">${escapeHtml(manifest.input_sha256)}</div></div>
    <div class="card"><div class="label">Confirmed / Potential / Indet. Paths</div><div class="val">${confirmed} / ${potential} / ${indeterminate}</div></div>
    <div class="card"><div class="label">Total Findings / Integrity Status</div><div class="val">${report.findings.length} | ${escapeHtml(hashStatus)}</div></div>
    <div class="card"><div class="label">Pipeline Duration (Measured)</div><div class="val">${typeof timings.total_ms === "number" ? `${timings.total_ms.toFixed(3)} ms` : "n/a"}</div></div>
    <div class="card"><div class="label">Redacted / after_unknown Pointers</div><div class="val">${report.resource_summary.redacted_count} redacted / ${report.resource_summary.unknown_count} unknown</div></div>
  </div>

  <h2>Security Findings</h2>
  <table>
    <thead><tr><th>Rule</th><th>Severity</th><th>Confidence</th><th>Classification</th><th>Finding &amp; Provenance</th><th>Recommended Remediation</th></tr></thead>
    <tbody>${findingsRows}</tbody>
  </table>

  <h2>Attack Paths</h2>
  <table>
    <thead><tr><th>Path ID</th><th>Classification</th><th>Confidence</th><th>Path Summary</th></tr></thead>
    <tbody>${pathRows}</tbody>
  </table>

  <h2>Engine Execution Statuses</h2>
  <table>
    <thead><tr><th>Engine</th><th>Status</th><th>Items</th><th>Execution Note</th></tr></thead>
    <tbody>${engineRows}</tbody>
  </table>
</body>
</html>`;
}
