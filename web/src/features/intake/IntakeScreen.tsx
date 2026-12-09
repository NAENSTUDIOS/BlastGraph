import { useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FileJson,
  FileText,
  History,
  Lock,
  Moon,
  PlayCircle,
  Shield,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import { useBlastGraphStore } from "../../app/store";
import { StagePipelinePanel } from "../../shared/components/StagePipelinePanel";
import { ToastHost } from "../../shared/components/ToastHost";
import {
  inspectUploadedPdf,
  MAX_PDF_INPUT_BYTES,
  type PdfInspectionResult,
} from "../../shared/utils/pdfPlanExtractor";

const MAX_CLIENT_BYTES = 5 * 1024 * 1024;

const DEMO_SCENARIOS = [
  {
    file: "scenario_1_bastion_to_rds.json",
    title: "Scenario 1: Public Bastion → Private RDS",
    subtitle: "SSH 0.0.0.0/0 bastion hop to Postgres + after_unknown edge + sensitive password redaction",
    badge: "VPC + UNKNOWN + REDACT",
  },
  {
    file: "scenario_2_wildcard_iam_s3.json",
    title: "Scenario 2: Wildcard Lambda Role → S3 & Secrets",
    subtitle: "Non-human IAM role escalation chain with optimal weighted hitting-set remediation",
    badge: "IAM + HITTING-SET",
  },
  {
    file: "scenario_3_hardened_baseline.json",
    title: "Scenario 3: Hardened Least-Privilege Baseline",
    subtitle: "Explicit IAM Deny + Permission Boundary + S3 Public Access Block (0 confirmed paths)",
    badge: "0 CONFIRMED PATHS",
  },
];

const SAMPLE_SYNTHETIC_TELEMETRY: Record<string, unknown> = {
  cloudtrail_trails: [
    {
      name: "synthetic-org-trail",
      management_events: true,
      read_write_type: "All",
      data_events_s3: false,
    },
  ],
  vpc_flow_logs: [
    {
      name: "synthetic-vpc-flow",
      enabled: true,
      traffic_type: "ALL",
    },
  ],
  required_fields_logged: ["userIdentity", "sourceIPAddress", "eventTime", "srcaddr", "dstport"],
  detection_rules: [
    { rule_id: "DET-IAM-ASSUME", matches_actions: ["sts:AssumeRole"], status: "ACTIVE" },
    { rule_id: "DET-NET-SSH", matches_actions: ["tcp/22"], status: "ACTIVE" },
  ],
};

export function IntakeScreen() {
  const theme = useBlastGraphStore((s) => s.theme);
  const toggleTheme = useBlastGraphStore((s) => s.toggleTheme);
  const engineStatus = useBlastGraphStore((s) => s.engineStatus);
  const coreVersion = useBlastGraphStore((s) => s.coreVersion);
  const pythonVersion = useBlastGraphStore((s) => s.pythonVersion);
  const engineError = useBlastGraphStore((s) => s.engineError);
  const busy = useBlastGraphStore((s) => s.busy);
  const preflight = useBlastGraphStore((s) => s.preflight);
  const rawPlanBytes = useBlastGraphStore((s) => s.rawPlanBytes);
  const artifactName = useBlastGraphStore((s) => s.artifactName);
  const telemetryName = useBlastGraphStore((s) => s.telemetryName);
  const pipelineStages = useBlastGraphStore((s) => s.pipelineStages);
  const recentRuns = useBlastGraphStore((s) => s.recentRuns);

  const loadDemoScenario = useBlastGraphStore((s) => s.loadDemoScenario);
  const runPreflightForBytes = useBlastGraphStore((s) => s.runPreflightForBytes);
  const analyzeRawBytes = useBlastGraphStore((s) => s.analyzeRawBytes);
  const importCloudReport = useBlastGraphStore((s) => s.importCloudReport);
  const setTelemetryFixture = useBlastGraphStore((s) => s.setTelemetryFixture);
  const clearTelemetryFixture = useBlastGraphStore((s) => s.clearTelemetryFixture);
  const reopenRecentRun = useBlastGraphStore((s) => s.reopenRecentRun);
  const pushToast = useBlastGraphStore((s) => s.pushToast);
  const clearError = useBlastGraphStore((s) => s.clearError);

  const planInputRef = useRef<HTMLInputElement>(null);
  const telemetryInputRef = useRef<HTMLInputElement>(null);
  const [selectedReportFile, setSelectedReportFile] = useState<File | null>(null);
  const [selectedManifestFile, setSelectedManifestFile] = useState<File | null>(null);
  const [localMsg, setLocalMsg] = useState<string | null>(null);
  const [isDraggingPlan, setIsDraggingPlan] = useState(false);
  const [pdfInspection, setPdfInspection] = useState<PdfInspectionResult | null>(null);

  async function handlePlanFile(file: File | undefined) {
    if (!file) return;
    clearError();
    setLocalMsg(null);
    setPdfInspection(null);

    const lowerName = file.name.toLowerCase();
    const isPdf = lowerName.endsWith(".pdf") || file.type === "application/pdf";
    const isJson = lowerName.endsWith(".json") || (file.type && file.type.includes("json"));

    if (!isPdf && !isJson) {
      const msg = `Unsupported file '${file.name}'. Upload a saved Terraform plan (.json) or PDF (.pdf).`;
      setLocalMsg(msg);
      pushToast(msg, "error");
      return;
    }
    if (file.size === 0) {
      const msg = `File '${file.name}' is empty (0 bytes).`;
      setLocalMsg(msg);
      pushToast(msg, "error");
      return;
    }
    const maxCap = isPdf ? MAX_PDF_INPUT_BYTES : MAX_CLIENT_BYTES;
    if (file.size > maxCap) {
      const msg = `File '${file.name}' (${file.size.toLocaleString()} bytes) exceeds ${isPdf ? "10 MiB" : "5 MiB"} offline safety cap.`;
      setLocalMsg(msg);
      pushToast(msg, "error");
      return;
    }

    const buf = new Uint8Array(await file.arrayBuffer());
    const hasPdfMagic =
      buf.length >= 5 &&
      buf[0] === 0x25 &&
      buf[1] === 0x50 &&
      buf[2] === 0x44 &&
      buf[3] === 0x46 &&
      buf[4] === 0x2d;

    if (isPdf || hasPdfMagic) {
      try {
        const res = await inspectUploadedPdf(file.name, buf);
        setPdfInspection(res);
        if (res.kind === "terraform_plan_json" && res.jsonBytes) {
          pushToast(
            `Extracted Terraform plan JSON from '${file.name}' (${res.jsonBytes.byteLength.toLocaleString()} bytes).`,
            "success",
          );
          await runPreflightForBytes(file.name, res.jsonBytes);
        } else if (res.kind === "blastgraph_report_json" && res.jsonBytes) {
          pushToast(
            `Detected BlastGraph report JSON inside '${file.name}'. Click "Open Extracted Report" below to inspect it.`,
            "info",
          );
        } else {
          pushToast(
            `Inspected PDF '${file.name}' (${res.pageCount} page(s), ${res.detectedResources.length} AWS resource reference(s) scanned).`,
            "info",
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to inspect PDF file.";
        setLocalMsg(msg);
        pushToast(msg, "error");
      }
      return;
    }

    await runPreflightForBytes(file.name, buf);
  }

  async function handleTelemetryFile(file: File | undefined) {
    if (!file) return;
    clearError();
    setLocalMsg(null);
    if (file.size > MAX_CLIENT_BYTES) {
      const msg = `Telemetry file '${file.name}' exceeds 5 MiB cap.`;
      setLocalMsg(msg);
      pushToast(msg, "error");
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Telemetry JSON must be an object containing cloudtrail_trails / vpc_flow_logs.");
      }
      await setTelemetryFixture(file.name, parsed as Record<string, unknown>);
    } catch (err) {
      const msg =
        err instanceof Error ? `Invalid telemetry JSON: ${err.message}` : "Invalid telemetry JSON.";
      setLocalMsg(msg);
      pushToast(msg, "error");
    }
  }

  async function handleCloudImport() {
    clearError();
    setLocalMsg(null);
    if (!selectedReportFile) {
      setLocalMsg("Select a BlastGraph report.json or report .pdf file first.");
      return;
    }
    let reportBytes: Uint8Array = new Uint8Array(await selectedReportFile.arrayBuffer());
    if (
      selectedReportFile.name.toLowerCase().endsWith(".pdf") ||
      (reportBytes.length >= 5 && reportBytes[0] === 0x25 && reportBytes[1] === 0x50)
    ) {
      try {
        const pdfRes = await inspectUploadedPdf(selectedReportFile.name, reportBytes);
        if (!pdfRes.jsonBytes) {
          const msg = `PDF '${selectedReportFile.name}' did not contain an embedded BlastGraph report JSON object.`;
          setLocalMsg(msg);
          pushToast(msg, "error");
          return;
        }
        reportBytes = pdfRes.jsonBytes;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to inspect uploaded report PDF.";
        setLocalMsg(msg);
        pushToast(msg, "error");
        return;
      }
    }
    const manifestBytes = selectedManifestFile
      ? new Uint8Array(await selectedManifestFile.arrayBuffer())
      : null;
    await importCloudReport(reportBytes, manifestBytes);
  }

  return (
    <div className="obsidian-canvas-grid min-h-screen text-[var(--text-primary)]">
      {/* Top Privacy & Engine Trust Bar */}
      <header className="obsidian-panel border-b px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-cyan-600/40 bg-cyan-500/10 text-cyan-700 dark:border-cyan-500/40 dark:text-cyan-400">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold tracking-tight">NAENSTUDIOS / BlastGraph</span>
                <span className="rounded border border-emerald-600/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                  100% OFFLINE WASM ENGINE — FILES NEVER LEAVE THIS BROWSER
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Nexus Aurora / Obsidian Workbench · Deterministic Terraform Plan IAM + VPC Attack
                Graph &amp; Remediation
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="rounded border border-slate-300 px-2.5 py-1 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:text-slate-200">
              {engineStatus === "ready"
                ? `Pyodide Py${pythonVersion} | core v${coreVersion}`
                : engineStatus === "loading"
                  ? "Booting Pyodide WASM..."
                  : engineStatus === "error"
                    ? "Engine Error"
                    : "Engine Idle (Boots on Run)"}
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle Light/Dark theme"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <ToastHost />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {(engineError || localMsg) && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-lg border border-rose-600/40 bg-rose-50 px-4 py-3 text-xs text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-200"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{engineError || localMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                clearError();
                setLocalMsg(null);
              }}
              className="shrink-0 rounded px-2 py-1 font-semibold underline hover:bg-rose-500/10"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Guided 5-Step Workflow & Privacy Contract */}
        <section className="obsidian-panel rounded-lg border p-4">
          <div className="flex flex-col gap-2 text-xs">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Workflow:{" "}
              <span className="font-normal text-slate-600 dark:text-slate-300">
                1. Save Terraform JSON plan → 2. Offline preflight &amp; redaction → 3. Watch live
                stages → 4. Inspect paths &amp; remediation → 5. Verify &amp; export
              </span>
            </span>
            <div>
              <code className="inline-block max-w-full rounded border border-slate-300 bg-slate-100 px-2.5 py-1 font-mono text-[11px] break-all text-cyan-800 dark:border-slate-800 dark:bg-slate-950 dark:text-cyan-300">
                terraform plan -out=tfplan &amp;&amp; terraform show -json tfplan &gt; plan.json
              </code>
            </div>
          </div>
          <p className="mt-2.5 flex items-start gap-1.5 text-xs text-amber-800 dark:text-amber-300">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Terraform saved plans may contain secrets. Automated redaction scrubs marked and
              common secret keys before analysis, but is non-exhaustive—review plan contents
              beforehand.
            </span>
          </p>
        </section>

        {/* Live Execution Pipeline Progress (Authentic Worker Stages Only) */}
        {pipelineStages.length > 0 && (
          <StagePipelinePanel
            stages={pipelineStages}
            title="Live File Processing & Engine Execution Pipeline"
            subtitle="Watch each stage run locally inside the Pyodide Web Worker with measured timings and actual item counts."
          />
        )}

        {/* 1-Click Curated Attack Graph Scenarios */}
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-sm font-bold tracking-wider text-slate-700 uppercase dark:text-slate-300">
              1-Click Curated Attack Graph Scenarios
            </h1>
            <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
              OFFLINE / SIMULATED MODES ONLY
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {DEMO_SCENARIOS.map((sc) => (
              <button
                key={sc.file}
                type="button"
                disabled={busy}
                onClick={() => loadDemoScenario(sc.file, sc.title)}
                className="group flex flex-col justify-between rounded-lg border border-slate-300 bg-white p-4 text-left transition hover:border-cyan-600 hover:shadow-md disabled:opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-cyan-500/60"
              >
                <div>
                  <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-cyan-800 dark:text-cyan-300">
                    {sc.badge}
                  </span>
                  <h2 className="mt-2.5 text-sm font-bold text-slate-900 group-hover:text-cyan-700 dark:text-slate-100 dark:group-hover:text-cyan-300">
                    {sc.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {sc.subtitle}
                  </p>
                </div>
                <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                  <PlayCircle className="h-4 w-4" />
                  <span>{busy ? "Analyzing in WASM..." : "Launch in Workbench"}</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Dropzone + Telemetry + Cloud Report Import */}
        <section className="grid gap-6 lg:grid-cols-2">
          {/* Local Terraform Plan Dropzone & Telemetry */}
          <div className="space-y-4 rounded-lg border border-slate-300 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div>
              <div className="flex items-center gap-2">
                <FileJson className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                <h2 className="text-sm font-bold">Analyze Local Terraform Plan (JSON or PDF)</h2>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                Accepts <code className="font-mono">.json</code> (max 5 MiB) or{" "}
                <code className="font-mono">.pdf</code> (max 10 MiB). Duplicate JSON keys rejected;
                embedded Terraform JSON in PDFs runs full Engines 1–7.
              </p>
            </div>

            <div
              role="region"
              aria-label="Terraform plan JSON dropzone"
              onDragEnter={(e) => {
                e.preventDefault();
                setIsDraggingPlan(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingPlan(true);
              }}
              onDragLeave={() => setIsDraggingPlan(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingPlan(false);
                handlePlanFile(e.dataTransfer.files[0]);
              }}
              className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 text-center transition ${
                isDraggingPlan
                  ? "border-cyan-500 bg-cyan-50 dark:bg-cyan-950/30"
                  : "border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-950"
              }`}
            >
              <Upload
                className={`h-6 w-6 ${
                  isDraggingPlan ? "text-cyan-600 dark:text-cyan-400" : "text-slate-500 dark:text-slate-400"
                }`}
              />
              <p className="mt-2 text-xs text-slate-700 dark:text-slate-200">
                {isDraggingPlan
                  ? "Release to inspect and validate file offline"
                  : "Drop saved plan.json or Terraform .pdf here or browse locally"}
              </p>
              <input
                id="plan-file-input"
                ref={planInputRef}
                type="file"
                aria-label="Choose local Terraform plan (.json or .pdf) file"
                accept=".json,.pdf,application/json,application/pdf"
                onChange={(e) => handlePlanFile(e.target.files?.[0])}
                className="sr-only"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => planInputRef.current?.click()}
                className="mt-3 min-h-[36px] rounded-md bg-cyan-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-600 disabled:opacity-60 dark:bg-cyan-600 dark:hover:bg-cyan-500"
              >
                Choose Local .json / .pdf
              </button>
            </div>

            {/* Optional Synthetic Telemetry JSON Upload (Engine 6) */}
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                  <Activity className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                  <span>Optional Synthetic Telemetry JSON (Engine 6)</span>
                </div>
                {telemetryName ? (
                  <button
                    type="button"
                    onClick={() => clearTelemetryFixture()}
                    className="flex min-h-[28px] items-center gap-1 rounded border border-rose-500/40 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:bg-rose-500/10 dark:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" /> Clear
                  </button>
                ) : null}
              </div>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                Supply CloudTrail, VPC Flow Log, and detection rule JSON to evaluate Detection
                Coverage; otherwise Engine 6 reports NOT_EVALUATED honestly.
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <label
                  htmlFor="telemetry-file-input"
                  className="inline-flex min-h-[32px] cursor-pointer items-center rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Upload Telemetry JSON
                </label>
                <input
                  id="telemetry-file-input"
                  ref={telemetryInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => handleTelemetryFile(e.target.files?.[0])}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() =>
                    setTelemetryFixture("sample_synthetic_telemetry.json", SAMPLE_SYNTHETIC_TELEMETRY)
                  }
                  className="min-h-[32px] rounded border border-cyan-600/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-800 hover:bg-cyan-500/20 dark:text-cyan-300"
                >
                  Load Synthetic Sample Telemetry
                </button>
                {telemetryName && (
                  <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                    Active: {telemetryName}
                  </span>
                )}
              </div>
            </div>

            {/* Local Preflight Drawer */}
            {preflight && rawPlanBytes && (
              <div className="space-y-2 rounded-md border border-emerald-600/30 bg-emerald-50/70 p-3.5 text-xs dark:border-emerald-500/30 dark:bg-slate-950">
                <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                  <span className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" /> Preflight Passed ({artifactName})
                  </span>
                  <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                    fmt {preflight.format_version} / tf {preflight.terraform_version}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                  <div>Changes: {preflight.resource_changes_count}</div>
                  <div className="text-amber-800 dark:text-amber-300">
                    Redacted: {preflight.redacted_count}
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    Unknown: {preflight.unknown_count}
                  </div>
                </div>
                <p className="text-[11px] text-amber-900 dark:text-amber-300">
                  <Lock className="mr-1 inline h-3 w-3" />
                  {preflight.secret_detection_notice}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => analyzeRawBytes(artifactName, rawPlanBytes)}
                  className="min-h-[36px] w-full rounded-md bg-emerald-700 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  {busy ? "Running 7 Engines..." : "Run Full 7-Engine Analysis"}
                </button>
              </div>
            )}

            {/* Local PDF Inspection Summary (when a .pdf is uploaded) */}
            {pdfInspection && pdfInspection.kind !== "terraform_plan_json" && (
              <div
                aria-label="Uploaded PDF document inspection"
                className="space-y-2.5 rounded-md border border-sky-600/40 bg-sky-50/70 p-3.5 text-xs dark:border-sky-500/40 dark:bg-slate-950"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold text-sky-900 dark:text-sky-200">
                    <FileText className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                    PDF Inspected: {pdfInspection.filename}
                  </span>
                  <span className="rounded border border-sky-600/30 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-800 dark:text-sky-300">
                    {pdfInspection.kind === "blastgraph_report_json"
                      ? "EMBEDDED_REPORT_JSON"
                      : "PDF_TEXT_INSPECTED"}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  <div>PDF v{pdfInspection.pdfVersion}</div>
                  <div>Pages: {pdfInspection.pageCount}</div>
                  <div>Streams: {pdfInspection.decodedStreamCount}/{pdfInspection.streamCount}</div>
                </div>
                {pdfInspection.kind === "blastgraph_report_json" && pdfInspection.jsonBytes ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void importCloudReport(pdfInspection.jsonBytes!, null)}
                    className="min-h-[34px] w-full rounded-md bg-cyan-700 py-1.5 text-xs font-semibold text-white hover:bg-cyan-600"
                  >
                    Open Extracted BlastGraph Report
                  </button>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                      <span className="rounded bg-slate-200 px-2 py-0.5 text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                        AWS refs: {pdfInspection.detectedResources.length}
                      </span>
                      <span className="rounded bg-slate-200 px-2 py-0.5 text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                        CIDRs: {pdfInspection.detectedCidrs.length}
                      </span>
                      <span className="rounded bg-slate-200 px-2 py-0.5 text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                        IAM signals: {pdfInspection.detectedIamSignals.length}
                      </span>
                    </div>
                    {pdfInspection.detectedResources.length > 0 && (
                      <div className="font-mono text-[11px] text-cyan-800 dark:text-cyan-300">
                        Detected resources: {pdfInspection.detectedResources.slice(0, 8).join(", ")}
                      </div>
                    )}
                    <p className="text-[11px] text-slate-700 dark:text-slate-300">
                      This PDF contains readable text without an embedded{" "}
                      <code className="font-mono">terraform show -json</code> payload. Deterministic
                      Engines 1–7 never fabricate attack paths from prose; export{" "}
                      <code className="font-mono">terraform show -json tfplan &gt; plan.json</code>{" "}
                      (or embed that JSON in the PDF) for full graph verification.
                    </p>
                    {pdfInspection.extractedText && (
                      <pre className="max-h-36 overflow-auto rounded border border-slate-300 bg-white p-2 font-mono text-[10px] text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                        {pdfInspection.extractedText.slice(0, 2000)}
                      </pre>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Import BlastGraph Cloud Report + Session History */}
          <div className="space-y-6">
            <div className="rounded-lg border border-slate-300 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-sm font-bold">Import BlastGraph Cloud Report + Manifest</h2>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                Verifies <code className="text-cyan-700 dark:text-cyan-300">report.json</code> bytes
                locally via WebCrypto SHA-256 against{" "}
                <code className="text-cyan-700 dark:text-cyan-300">manifest.json</code>.
              </p>

              <div className="mt-4 space-y-3 text-xs">
                <div>
                  <label
                    htmlFor="cloud-report-input"
                    className="block font-medium text-slate-700 dark:text-slate-200"
                  >
                    1. Report File (<code>report.json</code>)
                  </label>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <input
                      id="cloud-report-input"
                      type="file"
                      accept=".json,.pdf,application/json,application/pdf"
                      onChange={(e) => setSelectedReportFile(e.target.files?.[0] ?? null)}
                      className="sr-only"
                    />
                    <label
                      htmlFor="cloud-report-input"
                      className="inline-flex min-h-[32px] cursor-pointer items-center rounded border border-slate-300 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                    >
                      Select report (.json / .pdf)
                    </label>
                    <span className="min-w-0 truncate font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {selectedReportFile ? selectedReportFile.name : "No report selected"}
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cloud-manifest-input"
                    className="block font-medium text-slate-700 dark:text-slate-200"
                  >
                    2. Optional Manifest (<code>manifest.json</code> for SHA-256 verification)
                  </label>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <input
                      id="cloud-manifest-input"
                      type="file"
                      accept=".json,application/json"
                      onChange={(e) => setSelectedManifestFile(e.target.files?.[0] ?? null)}
                      className="sr-only"
                    />
                    <label
                      htmlFor="cloud-manifest-input"
                      className="inline-flex min-h-[32px] cursor-pointer items-center rounded border border-slate-300 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                    >
                      Select manifest.json
                    </label>
                    <span className="min-w-0 truncate font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {selectedManifestFile ? selectedManifestFile.name : "Optional manifest"}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!selectedReportFile || busy}
                  onClick={handleCloudImport}
                  className={`mt-2 min-h-[36px] w-full rounded-md border py-2 font-semibold transition ${
                    !selectedReportFile || busy
                      ? "cursor-not-allowed border-slate-300 bg-slate-100 text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500"
                      : "border-cyan-600/50 bg-cyan-600 text-white hover:bg-cyan-500 dark:bg-cyan-600 dark:hover:bg-cyan-500"
                  }`}
                >
                  Verify SHA-256 &amp; Open Report
                </button>
              </div>
            </div>

            {/* Session Analysis History */}
            <div className="rounded-lg border border-slate-300 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                <h2 className="text-sm font-bold">Recent Browser Session Analyses</h2>
              </div>
              {recentRuns.length === 0 ? (
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                  No completed analyses in this browser session yet. Launch a scenario or upload a
                  Terraform <code className="font-mono">plan.json</code> above.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {recentRuns.map((rec) => (
                    <li key={rec.id}>
                      <button
                        type="button"
                        onClick={() => reopenRecentRun(rec.id)}
                        className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs hover:border-cyan-500 dark:border-slate-800 dark:bg-slate-950"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                            {rec.name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                            {rec.reportSha256.slice(0, 12)} | Confirmed: {rec.confirmedCount} |
                            Findings: {rec.totalFindings}
                          </div>
                        </div>
                        <span className="shrink-0 font-semibold text-cyan-700 dark:text-cyan-400">
                          Open
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
