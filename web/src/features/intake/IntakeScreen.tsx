import { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileJson,
  Lock,
  Moon,
  PlayCircle,
  Shield,
  Sun,
  Upload,
} from "lucide-react";
import { useBlastGraphStore } from "../../app/store";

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

  const loadDemoScenario = useBlastGraphStore((s) => s.loadDemoScenario);
  const runPreflightForBytes = useBlastGraphStore((s) => s.runPreflightForBytes);
  const analyzeRawBytes = useBlastGraphStore((s) => s.analyzeRawBytes);
  const importCloudReport = useBlastGraphStore((s) => s.importCloudReport);
  const clearError = useBlastGraphStore((s) => s.clearError);

  const planInputRef = useRef<HTMLInputElement>(null);
  const reportInputRef = useRef<HTMLInputElement>(null);
  const manifestInputRef = useRef<HTMLInputElement>(null);
  const [selectedReportFile, setSelectedReportFile] = useState<File | null>(null);
  const [selectedManifestFile, setSelectedManifestFile] = useState<File | null>(null);
  const [localMsg, setLocalMsg] = useState<string | null>(null);

  async function handlePlanFile(file: File | undefined) {
    if (!file) return;
    clearError();
    setLocalMsg(null);
    if (file.size > MAX_CLIENT_BYTES) {
      setLocalMsg(`File '${file.name}' (${file.size} bytes) exceeds 5 MiB offline safety cap.`);
      return;
    }
    const buf = new Uint8Array(await file.arrayBuffer());
    await runPreflightForBytes(file.name, buf);
  }

  async function handleCloudImport() {
    clearError();
    setLocalMsg(null);
    if (!selectedReportFile) {
      setLocalMsg("Select a BlastGraph report.json file first.");
      return;
    }
    const reportBytes = new Uint8Array(await selectedReportFile.arrayBuffer());
    const manifestBytes = selectedManifestFile
      ? new Uint8Array(await selectedManifestFile.arrayBuffer())
      : null;
    await importCloudReport(reportBytes, manifestBytes);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Privacy & Engine Trust Bar */}
      <header className="border-b border-slate-200 bg-white/90 px-6 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-cyan-500/40 bg-cyan-500/10 text-cyan-400">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight">NAENSTUDIOS / BlastGraph</span>
                <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-500">
                  100% OFFLINE WASM ENGINE — FILES NEVER LEAVE THIS BROWSER
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Deterministic Terraform Plan IAM + VPC Attack Graph &amp; Remediation Workbench
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="rounded border border-slate-300 px-2.5 py-1 font-mono text-[11px] dark:border-slate-700">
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
              className="rounded-md border border-slate-300 p-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
        {(engineError || localMsg) && (
          <div
            role="alert"
            className="flex items-center justify-between rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-400"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{engineError || localMsg}</span>
            </div>
            <button type="button" onClick={() => { clearError(); setLocalMsg(null); }} className="underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Guided 5-Step Workflow & Privacy Contract */}
        <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              Workflow: <span className="font-normal text-slate-500 dark:text-slate-400">1. Save Terraform JSON plan → 2. Offline preflight &amp; redaction → 3. Explore attack graph &amp; evidence → 4. Simulate remediation → 5. Verify manifest</span>
            </span>
            <code className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-cyan-600 dark:border-slate-800 dark:bg-slate-950 dark:text-cyan-400">
              terraform plan -out=tfplan &amp;&amp; terraform show -json tfplan &gt; plan.json
            </code>
          </div>
          <p className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Terraform saved plans may contain secrets. Automated redaction scrubs marked and common secret keys before analysis, but is non-exhaustive—review plan contents beforehand.
            </span>
          </p>
        </section>

        {/* 10-Second Portfolio Demo Scenarios */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h1 className="text-sm font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              1-Click Curated Attack Graph Scenarios
            </h1>
            <span className="font-mono text-xs text-slate-500">OFFLINE / SIMULATED MODES ONLY</span>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {DEMO_SCENARIOS.map((sc) => (
              <button
                key={sc.file}
                type="button"
                disabled={busy}
                onClick={() => loadDemoScenario(sc.file, sc.title)}
                className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 text-left transition hover:border-cyan-500/60 hover:shadow-md disabled:opacity-60 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <span className="rounded bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-500">
                    {sc.badge}
                  </span>
                  <h2 className="mt-2.5 text-sm font-bold group-hover:text-cyan-400">{sc.title}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {sc.subtitle}
                  </p>
                </div>
                <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-cyan-500">
                  <PlayCircle className="h-4 w-4" />
                  <span>{busy ? "Analyzing in WASM..." : "Launch in Workbench"}</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Dropzone + Cloud Report Import */}
        <section className="grid gap-6 lg:grid-cols-2">
          {/* Local Terraform Plan Dropzone */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <FileJson className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-bold">Analyze Local Terraform Plan JSON</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Max 5 MiB. Duplicate JSON keys rejected; sensitive attributes redacted before graph construction.
            </p>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handlePlanFile(e.dataTransfer.files[0]);
              }}
              className="mt-4 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center dark:border-slate-700 dark:bg-slate-950"
            >
              <Upload className="h-6 w-6 text-slate-400" />
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                Drop saved <code className="text-cyan-400">plan.json</code> here or browse locally
              </p>
              <input
                ref={planInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => handlePlanFile(e.target.files?.[0])}
                className="hidden"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => planInputRef.current?.click()}
                className="mt-3 rounded-md bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500"
              >
                Choose Local plan.json
              </button>
            </div>

            {/* Local Preflight Drawer */}
            {preflight && rawPlanBytes && (
              <div className="mt-4 space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-center justify-between font-semibold">
                  <span className="flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" /> Preflight Passed ({artifactName})
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    fmt {preflight.format_version} / tf {preflight.terraform_version}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                  <div>Changes: {preflight.resource_changes_count}</div>
                  <div className="text-amber-400">Redacted: {preflight.redacted_count}</div>
                  <div className="text-slate-400">Unknown: {preflight.unknown_count}</div>
                </div>
                <p className="text-[11px] text-amber-400/90">
                  <Lock className="mr-1 inline h-3 w-3" />
                  {preflight.secret_detection_notice}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => analyzeRawBytes(artifactName, rawPlanBytes)}
                  className="w-full rounded-md bg-emerald-600 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  Run Full 7-Engine Analysis
                </button>
              </div>
            )}
          </div>

          {/* Import BlastGraph Cloud Report */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-bold">Import BlastGraph Cloud Report + Manifest</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Verifies <code className="text-cyan-400">report.json</code> bytes locally via WebCrypto SHA-256
              against <code className="text-cyan-400">manifest.json</code>.
            </p>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300">
                  1. Report File (<code>report.json</code>)
                </label>
                <input
                  ref={reportInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => setSelectedReportFile(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-xs text-slate-400 file:mr-3 file:rounded file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-xs file:text-slate-200"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300">
                  2. Optional Manifest (<code>manifest.json</code> for SHA-256 verification)
                </label>
                <input
                  ref={manifestInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => setSelectedManifestFile(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-xs text-slate-400 file:mr-3 file:rounded file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-xs file:text-slate-200"
                />
              </div>

              <button
                type="button"
                disabled={!selectedReportFile || busy}
                onClick={handleCloudImport}
                className="mt-2 w-full rounded-md border border-cyan-500/50 bg-cyan-500/15 py-2 font-semibold text-cyan-400 hover:bg-cyan-500/25 disabled:opacity-50"
              >
                Verify SHA-256 &amp; Open Report
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
