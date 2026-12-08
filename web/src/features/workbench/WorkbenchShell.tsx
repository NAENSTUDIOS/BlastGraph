import { useState } from "react";
import {
  Activity,
  ArrowLeft,
  Download,
  FileCheck2,
  Filter,
  GitBranch,
  Layers,
  Menu,
  Moon,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  TableProperties,
  X,
} from "lucide-react";
import { useBlastGraphStore, type LayerFilter, type WorkbenchView } from "../../app/store";
import { downloadTextFile } from "../../shared/utils/reportVerification";
import { DetectionMatrixView } from "../detection/DetectionMatrixView";
import { FindingsTableView } from "../findings/FindingsTableView";
import { AttackGraphCanvas } from "../graph/AttackGraphCanvas";
import { EvidenceInspector } from "../inspector/EvidenceInspector";
import { ManifestView } from "../manifest/ManifestView";
import { RemediationSimulatorView } from "../remediation/RemediationSimulatorView";

const NAV_ITEMS: { id: WorkbenchView; label: string; icon: typeof GitBranch }[] = [
  { id: "workbench", label: "Attack Graph", icon: GitBranch },
  { id: "remediation", label: "Remediation Sim", icon: SlidersHorizontal },
  { id: "findings", label: "Findings Table", icon: TableProperties },
  { id: "detection", label: "Detection Matrix", icon: Activity },
  { id: "manifest", label: "Manifest & Timings", icon: FileCheck2 },
];

const LAYER_FILTERS: { id: LayerFilter; label: string }[] = [
  { id: "CONFIRMED_IN_MODEL", label: "Confirmed" },
  { id: "POTENTIAL", label: "Potential" },
  { id: "INDETERMINATE", label: "Indeterminate" },
  { id: "IAM", label: "IAM Edges" },
  { id: "VPC", label: "VPC Edges" },
];

export function WorkbenchShell() {
  const theme = useBlastGraphStore((s) => s.theme);
  const activeView = useBlastGraphStore((s) => s.activeView);
  const artifactName = useBlastGraphStore((s) => s.artifactName);
  const bundle = useBlastGraphStore((s) => s.bundle);
  const simulatedBundle = useBlastGraphStore((s) => s.simulatedBundle);
  const viewMode = useBlastGraphStore((s) => s.viewMode);
  const selectedPathId = useBlastGraphStore((s) => s.selectedPathId);
  const activeFilters = useBlastGraphStore((s) => s.activeFilters);
  const layoutDirection = useBlastGraphStore((s) => s.layoutDirection);
  const importedHashStatus = useBlastGraphStore((s) => s.importedHashStatus);

  const toggleTheme = useBlastGraphStore((s) => s.toggleTheme);
  const setActiveView = useBlastGraphStore((s) => s.setActiveView);
  const setViewMode = useBlastGraphStore((s) => s.setViewMode);
  const selectPath = useBlastGraphStore((s) => s.selectPath);
  const toggleFilter = useBlastGraphStore((s) => s.toggleFilter);
  const setLayoutDirection = useBlastGraphStore((s) => s.setLayoutDirection);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  if (!bundle) return null;

  const activeBundle = viewMode === "simulated" && simulatedBundle ? simulatedBundle : bundle;
  const paths = bundle.report.graph.paths;
  const confirmedCount =
    bundle.summary.confirmed_path_count ??
    paths.filter((p) => p.classification === "CONFIRMED_IN_MODEL").length;
  const potentialCount =
    bundle.summary.potential_path_count ??
    paths.filter((p) => p.classification === "POTENTIAL").length;
  const indetCount =
    bundle.summary.indeterminate_path_count ??
    paths.filter((p) => p.classification === "INDETERMINATE").length;
  const canSimulate =
    bundle.report.remediation.candidates.length > 0 || simulatedBundle !== null;

  function handleExportSvg() {
    const svg = document.querySelector("#blastgraph-canvas-wrapper svg.react-flow__edges");
    const serialized = svg
      ? new XMLSerializer().serializeToString(svg)
      : `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="80"><text x="16" y="40">BlastGraph ${artifactName} (${bundle?.manifest.report_sha256.slice(0, 12)})</text></svg>`;
    downloadTextFile("blastgraph-topology.svg", serialized, "image/svg+xml");
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top IDE Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:px-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            aria-label="Toggle workspace navigation rail"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="rounded border border-slate-300 p-1.5 hover:bg-slate-100 md:hidden dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {mobileNavOpen ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveView("intake")}
            className="flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Intake</span>
          </button>

          <div className="flex min-w-0 items-center gap-2">
            <Shield className="h-4 w-4 shrink-0 text-cyan-400" />
            <span className="max-w-[140px] truncate text-xs font-bold sm:max-w-[260px]">
              {artifactName}
            </span>
          </div>

          <span
            className={`hidden rounded px-2 py-0.5 font-mono text-[10px] font-bold sm:inline ${
              viewMode === "simulated"
                ? "bg-amber-500/15 text-amber-500"
                : "bg-cyan-500/15 text-cyan-500"
            }`}
          >
            {viewMode === "simulated" ? "SIMULATED" : activeBundle.report.metadata.mode}
          </span>

          <span className="hidden rounded border border-slate-300 px-2 py-0.5 font-mono text-[10px] text-slate-500 lg:inline dark:border-slate-700 dark:text-slate-400">
            {importedHashStatus === "VERIFIED"
              ? `REPORT HASH VERIFIED ${bundle.manifest.report_sha256.slice(0, 10)}`
              : `SHA256 ${bundle.manifest.report_sha256.slice(0, 10)}`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Current vs Simulated Toggle */}
          <div className="flex rounded-md border border-slate-300 bg-slate-100 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setViewMode("current")}
              className={`rounded px-2.5 py-1 font-medium ${
                viewMode === "current"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100"
                  : "text-slate-500"
              }`}
            >
              Current State
            </button>
            <button
              type="button"
              disabled={!canSimulate}
              onClick={() => setViewMode("simulated")}
              className={`rounded px-2.5 py-1 font-medium disabled:opacity-40 ${
                viewMode === "simulated" ? "bg-emerald-600 text-white" : "text-slate-500"
              }`}
            >
              Simulated Fix
            </button>
          </div>

          <button
            type="button"
            onClick={() => setLayoutDirection(layoutDirection === "LR" ? "TB" : "LR")}
            className="hidden items-center gap-1 rounded border border-slate-300 px-2 py-1 font-mono text-[11px] hover:bg-slate-100 sm:flex dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{layoutDirection}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadTextFile("report.json", JSON.stringify(bundle.report, null, 2))
            }
            className="hidden items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] hover:bg-slate-100 md:flex dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> Report
          </button>

          <button
            type="button"
            onClick={handleExportSvg}
            className="hidden items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] hover:bg-slate-100 lg:flex dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> SVG
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="rounded border border-slate-300 p-1.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* Main 3-Pane IDE Body */}
      <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left Navigation & Attack Paths Rail (260px; toggleable on mobile) */}
        <aside
          aria-label="Workspace Navigation and Attack Paths"
          className={`${
            mobileNavOpen
              ? "absolute inset-y-0 left-0 z-30 flex shadow-xl"
              : "hidden md:flex"
          } w-[260px] shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900`}
        >
          <nav aria-label="Primary Views" className="space-y-1 border-b border-slate-200 p-2 dark:border-slate-800">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveView(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium ${
                    active
                      ? "bg-cyan-500/15 text-cyan-400"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Separated Path Totals */}
          <div className="grid grid-cols-3 gap-1 border-b border-slate-200 p-2 text-center font-mono text-[10px] dark:border-slate-800">
            <div className="rounded bg-rose-500/10 px-1 py-1 text-rose-400">
              <div className="font-bold">{confirmedCount}</div>
              <div>Confirmed</div>
            </div>
            <div className="rounded bg-amber-500/10 px-1 py-1 text-amber-400">
              <div className="font-bold">{potentialCount}</div>
              <div>Potential</div>
            </div>
            <div className="rounded bg-slate-500/15 px-1 py-1 text-slate-400">
              <div className="font-bold">{indetCount}</div>
              <div>Indet.</div>
            </div>
          </div>

          {/* Attack Paths Selector */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                Attack Paths ({paths.length})
              </span>
              {selectedPathId && (
                <button
                  type="button"
                  onClick={() => selectPath(null)}
                  className="text-[10px] text-cyan-400 hover:underline"
                >
                  Show All
                </button>
              )}
            </div>

            {paths.length === 0 ? (
              <div className="rounded border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-400">
                Zero attack paths identified in modeled graph.
              </div>
            ) : (
              <div className="space-y-2">
                {paths.map((p) => {
                  const isSelected = selectedPathId === p.path_id;
                  const clsColor =
                    p.classification === "CONFIRMED_IN_MODEL"
                      ? "text-rose-400"
                      : p.classification === "POTENTIAL"
                        ? "text-amber-400"
                        : "text-slate-400";
                  return (
                    <button
                      key={p.path_id}
                      type="button"
                      onClick={() => selectPath(isSelected ? null : p.path_id)}
                      className={`w-full rounded-md border p-2 text-left text-[11px] transition ${
                        isSelected
                          ? "border-cyan-500 bg-cyan-500/10"
                          : "border-slate-200 hover:border-slate-400 dark:border-slate-800"
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono font-bold">
                        <span>{p.path_id}</span>
                        <span className={`text-[9px] ${clsColor}`}>{p.classification}</span>
                      </div>
                      <div className="mt-1 truncate font-mono text-[10px] text-slate-400">
                        {p.summary}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Layer Filters */}
            <div className="mt-5 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                <Filter className="h-3.5 w-3.5" />
                <span>Layer Filters</span>
              </div>
              <div className="space-y-1.5">
                {LAYER_FILTERS.map((lf) => (
                  <label
                    key={lf.id}
                    className="flex cursor-pointer items-center justify-between text-xs text-slate-600 dark:text-slate-300"
                  >
                    <span>{lf.label}</span>
                    <input
                      type="checkbox"
                      checked={activeFilters[lf.id]}
                      onChange={() => toggleFilter(lf.id)}
                      className="accent-cyan-500"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="mt-4 rounded border border-slate-200 p-2 font-mono text-[10px] text-slate-400 dark:border-slate-800">
              <ShieldAlert className="mr-1 inline h-3 w-3 text-rose-400" />
              Findings: {bundle.summary.total_findings} | Critical:{" "}
              {bundle.summary.severity_counts.CRITICAL}
            </div>
          </div>
        </aside>

        {/* Center Workspace */}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {activeView === "workbench" && <AttackGraphCanvas />}
          {activeView === "remediation" && <RemediationSimulatorView />}
          {activeView === "findings" && <FindingsTableView />}
          {activeView === "detection" && <DetectionMatrixView />}
          {activeView === "manifest" && <ManifestView />}
        </main>

        {/* Right Evidence Inspector */}
        {activeView === "workbench" && <EvidenceInspector />}
      </div>
    </div>
  );
}
