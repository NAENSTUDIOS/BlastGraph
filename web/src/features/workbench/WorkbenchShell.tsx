import { useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Download,
  FileCheck2,
  FileCode2,
  Filter,
  GitBranch,
  Layers,
  Menu,
  Moon,
  Search,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  TableProperties,
  X,
} from "lucide-react";
import { useBlastGraphStore, type LayerFilter, type WorkbenchView } from "../../app/store";
import { CommandPaletteModal } from "../../shared/components/CommandPaletteModal";
import { ExecutiveVerdictBanner } from "../../shared/components/ObsidianPrimitives";
import { ToastHost } from "../../shared/components/ToastHost";
import { buildStandaloneHtmlReport } from "../../shared/utils/htmlReportExport";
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
  { id: "manifest", label: "Manifest & Pipeline", icon: FileCheck2 },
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
  const resetRemediationControls = useBlastGraphStore((s) => s.resetRemediationControls);
  const rawPlanBytes = useBlastGraphStore((s) => s.rawPlanBytes);
  const pushToast = useBlastGraphStore((s) => s.pushToast);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    function onGlobalKey(ev: KeyboardEvent) {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") {
        ev.preventDefault();
        setPaletteOpen((p) => !p);
      }
    }
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    function onKeyDown(ev: KeyboardEvent) {
      if (ev.key === "Escape") {
        setMobileNavOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileNavOpen]);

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

  function handleExportJson() {
    if (!bundle) return;
    downloadTextFile("report.json", JSON.stringify(bundle.report, null, 2));
    pushToast("Downloaded report.json", "success");
  }

  function handleExportHtml() {
    if (!bundle) return;
    const html = buildStandaloneHtmlReport(bundle, artifactName, importedHashStatus);
    downloadTextFile("blastgraph-report.html", html, "text/html");
    pushToast("Downloaded sanitized standalone HTML report (blastgraph-report.html)", "success");
  }

  function handleExportSvg() {
    if (!bundle) return;
    const svg = document.querySelector("#blastgraph-canvas-wrapper svg.react-flow__edges");
    const serialized = svg
      ? new XMLSerializer().serializeToString(svg)
      : `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="80"><text x="16" y="40">BlastGraph ${artifactName} (${bundle.manifest.report_sha256.slice(0, 12)})</text></svg>`;
    downloadTextFile("blastgraph-topology.svg", serialized, "image/svg+xml");
    pushToast("Downloaded blastgraph-topology.svg", "success");
  }

  const showInspector = activeView === "workbench" || activeView === "remediation";

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top 48px Obsidian Navigation Bar */}
      <header className="obsidian-panel flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            aria-label="Toggle workspace navigation rail"
            aria-expanded={mobileNavOpen}
            aria-controls="workspace-nav-rail"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="flex h-8 w-8 items-center justify-center rounded border border-slate-300 text-slate-700 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveView("intake")}
            className="flex min-h-[32px] items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Intake</span>
          </button>

          <div className="flex min-w-0 items-center gap-2">
            <Shield className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-400" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  title={artifactName}
                  className="max-w-[140px] truncate text-xs font-bold sm:max-w-[220px] xl:max-w-[320px]"
                >
                  {artifactName}
                </span>
                <span className="hidden text-[10px] font-medium text-slate-500 xl:inline dark:text-slate-400">
                  by NAENSTUDIOS
                </span>
              </div>
            </div>
          </div>

          <span
            className={`hidden rounded border px-2 py-0.5 font-mono text-[10px] font-bold sm:inline ${
              viewMode === "simulated"
                ? "border-emerald-600/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                : importedHashStatus === "VERIFIED"
                  ? "border-emerald-600/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                  : "border-cyan-600/35 bg-cyan-500/15 text-cyan-800 dark:text-cyan-300"
            }`}
          >
            {viewMode === "simulated"
              ? "SIMULATED FIX"
              : importedHashStatus === "VERIFIED"
                ? "CLOUD REPORT VERIFIED"
                : `${activeBundle.report.metadata.mode} WASM`}
          </span>

          <button
            type="button"
            onClick={() => setActiveView("manifest")}
            className="hidden rounded border border-slate-300 px-2 py-0.5 font-mono text-[10px] text-slate-600 hover:bg-slate-100 lg:inline dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {importedHashStatus === "VERIFIED"
              ? `SHA-256 Verified · ${bundle.manifest.report_sha256.slice(0, 8)}`
              : `SHA256 ${bundle.manifest.report_sha256.slice(0, 10)}`}
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Current vs Simulated Toggle */}
          <div className="flex rounded-md border border-slate-300 bg-slate-100 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setViewMode("current")}
              className={`min-h-[28px] rounded px-2 py-1 font-medium sm:px-2.5 ${
                viewMode === "current"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Current
            </button>
            <button
              type="button"
              disabled={!canSimulate}
              onClick={() => setViewMode("simulated")}
              className={`min-h-[28px] rounded px-2 py-1 font-medium disabled:opacity-40 sm:px-2.5 ${
                viewMode === "simulated"
                  ? "bg-emerald-700 text-white dark:bg-emerald-600"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Simulated Fix
            </button>
          </div>

          <button
            type="button"
            onClick={() => setLayoutDirection(layoutDirection === "LR" ? "TB" : "LR")}
            aria-label={`Switch graph layout direction (current ${layoutDirection})`}
            className="hidden min-h-[32px] items-center gap-1 rounded border border-slate-300 px-2 py-1 font-mono text-[11px] text-slate-700 hover:bg-slate-100 sm:flex dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{layoutDirection}</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="hidden min-h-[32px] items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100 md:flex dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> JSON
          </button>

          <button
            type="button"
            onClick={handleExportHtml}
            className="hidden min-h-[32px] items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100 lg:flex dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileCode2 className="h-3.5 w-3.5" /> HTML
          </button>

          <button
            type="button"
            onClick={handleExportSvg}
            className="hidden min-h-[32px] items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100 xl:flex dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> SVG
          </button>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open command palette (Ctrl+K)"
            className="hidden min-h-[32px] items-center gap-1.5 rounded border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 sm:flex dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Search</span>
            <kbd className="rounded bg-slate-200 px-1 font-mono text-[10px] dark:bg-slate-800">
              Ctrl+K
            </kbd>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="flex h-8 w-8 items-center justify-center rounded border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      <ToastHost />

      {/* Main 3-Pane IDE Body: Left rail stays beside center+inspector on desktop (>=1024px), drawer below */}
      <div className="relative flex min-h-0 flex-1 flex-row">
        {mobileNavOpen && (
          <div
            aria-hidden="true"
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 z-20 bg-black/50 lg:hidden"
          />
        )}

        {/* Left Navigation & Attack Paths Rail (260px; accessible overlay drawer on tablet/mobile) */}
        <aside
          id="workspace-nav-rail"
          aria-label="Workspace Navigation and Attack Paths"
          className={`${
            mobileNavOpen
              ? "fixed inset-y-0 left-0 z-30 flex shadow-2xl"
              : "hidden lg:flex"
          } obsidian-panel w-[260px] shrink-0 flex-col border-r`}
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2 lg:hidden dark:border-slate-800">
            <span className="text-xs font-bold">Workspace Menu</span>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="flex h-7 w-7 items-center justify-center rounded border border-slate-300 dark:border-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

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
                  className={`flex min-h-[36px] w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium ${
                    active
                      ? "bg-cyan-500/15 font-semibold text-cyan-800 dark:text-cyan-300"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Separated Path Totals */}
          <div className="grid grid-cols-3 gap-1 border-b border-slate-200 p-2 text-center font-mono text-[11px] dark:border-slate-800">
            <div className="rounded bg-rose-500/10 px-1 py-1.5 text-rose-800 dark:text-rose-300">
              <div className="font-bold">{confirmedCount}</div>
              <div>Confirmed</div>
            </div>
            <div className="rounded bg-amber-500/10 px-1 py-1.5 text-amber-800 dark:text-amber-300">
              <div className="font-bold">{potentialCount}</div>
              <div>Potential</div>
            </div>
            <div className="rounded bg-slate-500/15 px-1 py-1.5 text-slate-700 dark:text-slate-300">
              <div className="font-bold">{indetCount}</div>
              <div>Indet.</div>
            </div>
          </div>

          {/* Attack Paths Selector */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wider text-slate-600 uppercase dark:text-slate-400">
                Attack Paths ({paths.length})
              </span>
              {selectedPathId && (
                <button
                  type="button"
                  onClick={() => selectPath(null)}
                  className="text-[11px] font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                >
                  Show All
                </button>
              )}
            </div>

            {paths.length === 0 ? (
              <div className="rounded border border-emerald-600/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-800 dark:text-emerald-300">
                Zero attack paths identified in modeled graph.
              </div>
            ) : (
              <div className="space-y-2">
                {paths.map((p) => {
                  const isSelected = selectedPathId === p.path_id;
                  const clsColor =
                    p.classification === "CONFIRMED_IN_MODEL"
                      ? "text-rose-700 dark:text-rose-300"
                      : p.classification === "POTENTIAL"
                        ? "text-amber-700 dark:text-amber-300"
                        : "text-slate-600 dark:text-slate-300";
                  return (
                    <button
                      key={p.path_id}
                      type="button"
                      onClick={() => selectPath(isSelected ? null : p.path_id)}
                      className={`w-full rounded-md border p-2 text-left text-[11px] transition ${
                        isSelected
                          ? "border-cyan-500 bg-cyan-500/10"
                          : "border-slate-300 hover:border-slate-400 dark:border-slate-800"
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono font-bold">
                        <span>{p.path_id}</span>
                        <span className={`text-[10px] ${clsColor}`}>{p.classification}</span>
                      </div>
                      <div className="mt-1 truncate font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {p.summary}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Layer Filters */}
            <div className="mt-5 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-600 uppercase dark:text-slate-400">
                <Filter className="h-3.5 w-3.5" />
                <span>Layer Filters</span>
              </div>
              <div className="space-y-1.5">
                {LAYER_FILTERS.map((lf) => (
                  <label
                    key={lf.id}
                    className="flex min-h-[28px] cursor-pointer items-center justify-between text-xs text-slate-700 dark:text-slate-300"
                  >
                    <span>{lf.label}</span>
                    <input
                      type="checkbox"
                      checked={activeFilters[lf.id]}
                      onChange={() => toggleFilter(lf.id)}
                      className="h-4 w-4 accent-cyan-600"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Mobile/Compact Actions inside Drawer so nothing vanishes on <640px */}
            <div className="mt-5 space-y-1.5 border-t border-slate-200 pt-3 xl:hidden dark:border-slate-800">
              <div className="text-[11px] font-bold tracking-wider text-slate-600 uppercase dark:text-slate-400">
                Layout &amp; Exports
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setLayoutDirection(layoutDirection === "LR" ? "TB" : "LR")}
                  className="min-h-[32px] rounded border border-slate-300 px-2 py-1 text-[11px] font-medium dark:border-slate-700"
                >
                  Layout: {layoutDirection}
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="min-h-[32px] rounded border border-slate-300 px-2 py-1 text-[11px] font-medium dark:border-slate-700"
                >
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={handleExportHtml}
                  className="min-h-[32px] rounded border border-slate-300 px-2 py-1 text-[11px] font-medium dark:border-slate-700"
                >
                  Export HTML
                </button>
                <button
                  type="button"
                  onClick={handleExportSvg}
                  className="min-h-[32px] rounded border border-slate-300 px-2 py-1 text-[11px] font-medium dark:border-slate-700"
                >
                  Export SVG
                </button>
              </div>
            </div>

            <div className="mt-4 rounded border border-slate-300 p-2 font-mono text-[11px] text-slate-700 dark:border-slate-800 dark:text-slate-300">
              <ShieldAlert className="mr-1 inline h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
              Findings: {bundle.summary.total_findings} | Critical:{" "}
              {bundle.summary.severity_counts.CRITICAL}
            </div>
          </div>

          {/* Compact Engine Telemetry Footer */}
          {bundle.report.engine_statuses && (
            <div className="border-t border-slate-200 p-2.5 text-[10px] dark:border-slate-800">
              <div className="mb-1.5 font-bold tracking-wider text-slate-600 uppercase dark:text-slate-400">
                Engine Telemetry
              </div>
              <div className="space-y-1 font-mono">
                {Object.entries(bundle.report.engine_statuses).map(([key, st]) => {
                  const dot =
                    st.status === "EVALUATED"
                      ? "bg-emerald-500"
                      : st.status === "FAILED"
                        ? "bg-rose-500"
                        : "bg-slate-400";
                  return (
                    <div key={key} className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 truncate text-slate-700 dark:text-slate-300">
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
                        <span className="truncate">{key}</span>
                      </span>
                      <span className="shrink-0 text-slate-500 dark:text-slate-400">
                        {st.status === "NOT_APPLICABLE"
                          ? "N/A"
                          : st.status === "NOT_EVALUATED"
                            ? "UNRUN"
                            : "OK"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        {/* Center Workspace + Verdict Banner + Right Inspector wrapper */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {showInspector && (
            <ExecutiveVerdictBanner
              bundle={viewMode === "simulated" && simulatedBundle ? simulatedBundle : bundle}
              viewMode={viewMode}
              canSimulate={canSimulate}
              onSimulateOptimal={() => {
                if (rawPlanBytes) void resetRemediationControls();
                setViewMode("simulated");
              }}
              onSwitchCurrent={() => setViewMode("current")}
              onSelectPath={(pid) => selectPath(pid)}
            />
          )}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
            <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto lg:overflow-hidden">
              {activeView === "workbench" && <AttackGraphCanvas />}
              {activeView === "remediation" && <RemediationSimulatorView />}
              {activeView === "findings" && <FindingsTableView />}
              {activeView === "detection" && <DetectionMatrixView />}
              {activeView === "manifest" && <ManifestView />}
            </main>

            {/* Right Evidence Inspector (Visible in BOTH Attack Graph AND Remediation Sim) */}
            {showInspector && <EvidenceInspector />}
          </div>
        </div>
      </div>
      <CommandPaletteModal open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
