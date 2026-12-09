import { create } from "zustand";
import type {
  AnalysisBundle,
  Classification,
  FindingData,
  PreflightResult,
} from "../shared/types/reportSchema";
import { verifyCloudReportImport } from "../shared/utils/reportVerification";
import type { PipelineStageEvent } from "../worker/protocol";
import { pyodideClient } from "../worker/pyodideClient";

export type WorkbenchView =
  | "intake"
  | "workbench"
  | "remediation"
  | "findings"
  | "detection"
  | "manifest";

export type LayerFilter = "CONFIRMED_IN_MODEL" | "POTENTIAL" | "INDETERMINATE" | "IAM" | "VPC";

export interface NodePosition {
  x: number;
  y: number;
  width?: number;
  height?: number;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: "info" | "success" | "warning" | "error";
}

export interface RecentRunRecord {
  id: string;
  name: string;
  inputSha256: string;
  reportSha256: string;
  confirmedCount: number;
  totalFindings: number;
  timestamp: string;
  rawPlanBytes: Uint8Array | null;
  bundle: AnalysisBundle;
}

interface BlastGraphState {
  theme: "dark" | "light";
  activeView: WorkbenchView;
  engineStatus: "idle" | "loading" | "ready" | "error";
  engineError: string | null;
  coreVersion: string | null;
  pythonVersion: string | null;
  busy: boolean;

  artifactName: string;
  rawPlanBytes: Uint8Array | null;
  telemetryName: string | null;
  telemetryFixture: Record<string, unknown> | null;
  preflight: PreflightResult | null;
  bundle: AnalysisBundle | null;
  simulatedBundle: AnalysisBundle | null;
  viewMode: "current" | "simulated";
  importedHashStatus: "NONE" | "VERIFIED" | "UNVERIFIED_NO_MANIFEST" | "HASH_MISMATCH";
  importedStatusNote: string | null;
  pipelineStages: PipelineStageEvent[];
  toasts: ToastItem[];
  recentRuns: RecentRunRecord[];

  selectedPathId: string | null;
  playbackStepIndex: number;
  isPlayingPath: boolean;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  selectedFinding: FindingData | null;
  inspectorTab: "why" | "evidence" | "detection";
  layoutDirection: "LR" | "TB";
  activeFilters: Record<LayerFilter, boolean>;

  selectedControlIds: string[];
  frozenPositions: Record<string, NodePosition> | null;

  toggleTheme: () => void;
  setActiveView: (view: WorkbenchView) => void;
  setInspectorTab: (tab: "why" | "evidence" | "detection") => void;
  setLayoutDirection: (dir: "LR" | "TB") => void;
  toggleFilter: (filter: LayerFilter) => void;
  selectPath: (pathId: string | null) => void;
  setPlaybackStep: (step: number) => void;
  setIsPlayingPath: (playing: boolean) => void;
  selectNode: (nodeId: string | null) => void;
  selectEdge: (edgeId: string | null) => void;
  selectFinding: (finding: FindingData | null) => void;
  setViewMode: (mode: "current" | "simulated") => void;
  setFrozenPositions: (positions: Record<string, NodePosition> | null) => void;

  bootEngine: () => Promise<void>;
  runPreflightForBytes: (name: string, bytes: Uint8Array) => Promise<void>;
  analyzeRawBytes: (name: string, bytes: Uint8Array) => Promise<void>;
  loadDemoScenario: (scenarioFile: string, displayName: string) => Promise<void>;
  toggleRemediationControl: (controlId: string) => Promise<void>;
  resetRemediationControls: () => Promise<void>;
  importCloudReport: (reportBytes: Uint8Array, manifestBytes?: Uint8Array | null) => Promise<void>;
  setTelemetryFixture: (name: string, fixture: Record<string, unknown>) => Promise<void>;
  clearTelemetryFixture: () => Promise<void>;
  reopenRecentRun: (id: string) => void;
  pushToast: (message: string, tone?: ToastItem["tone"]) => void;
  dismissToast: (id: string) => void;
  clearError: () => void;
}

const DEFAULT_FILTERS: Record<LayerFilter, boolean> = {
  CONFIRMED_IN_MODEL: true,
  POTENTIAL: true,
  INDETERMINATE: true,
  IAM: true,
  VPC: true,
};

function applyThemeClass(theme: "dark" | "light"): void {
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }
}

function buildPendingAnalysisStages(name: string, byteCount: number): PipelineStageEvent[] {
  const nowIso = new Date().toISOString();
  return [
    {
      stageId: "file_received",
      order: 0,
      label: "File Received (Local Browser Memory)",
      status: "COMPLETED",
      startedAtIso: nowIso,
      finishedAtIso: nowIso,
      durationMs: 0,
      summary: `Accepted '${name}' (${byteCount.toLocaleString()} bytes) strictly inside browser memory.`,
      metrics: { size_bytes: byteCount },
    },
    { stageId: "wasm_boot", order: 1, label: "Offline WASM Engine", status: "PENDING" },
    { stageId: "input_validation", order: 2, label: "Input Validation", status: "PENDING" },
    {
      stageId: "terraform_normalization",
      order: 3,
      label: "Sensitive Redaction & Normalization",
      status: "PENDING",
    },
    { stageId: "iam_analysis", order: 4, label: "IAM Policy & Governance Evaluation", status: "PENDING" },
    { stageId: "vpc_reachability", order: 5, label: "VPC & Network Reachability Analysis", status: "PENDING" },
    { stageId: "attack_graph", order: 6, label: "Attack Graph & Risk Path Compilation", status: "PENDING" },
    { stageId: "remediation_optimization", order: 7, label: "Remediation Optimization", status: "PENDING" },
    { stageId: "detection_coverage", order: 8, label: "Detection Telemetry Coverage", status: "PENDING" },
    {
      stageId: "evidence_manifest",
      order: 9,
      label: "Evidence, Service Rules & RFC 8785 Manifest",
      status: "PENDING",
    },
  ];
}

function mergeStageEvent(
  current: PipelineStageEvent[],
  incoming: PipelineStageEvent
): PipelineStageEvent[] {
  const idx = current.findIndex((s) => s.stageId === incoming.stageId);
  if (idx === -1) {
    return [...current, incoming].sort((a, b) => a.order - b.order);
  }
  const next = [...current];
  next[idx] = incoming;
  return next;
}

function failActiveStage(current: PipelineStageEvent[], errorMsg: string): PipelineStageEvent[] {
  const nowIso = new Date().toISOString();
  let marked = false;
  return current.map((s) => {
    if (!marked && s.status === "RUNNING") {
      marked = true;
      return { ...s, status: "FAILED", finishedAtIso: nowIso, error: errorMsg };
    }
    return s;
  });
}

let toastSeq = 0;

export const useBlastGraphStore = create<BlastGraphState>((set, get) => ({
  theme: "dark",
  activeView: "intake",
  engineStatus: "idle",
  engineError: null,
  coreVersion: null,
  pythonVersion: null,
  busy: false,

  artifactName: "No artifact loaded",
  rawPlanBytes: null,
  telemetryName: null,
  telemetryFixture: null,
  preflight: null,
  bundle: null,
  simulatedBundle: null,
  viewMode: "current",
  importedHashStatus: "NONE",
  importedStatusNote: null,
  pipelineStages: [],
  toasts: [],
  recentRuns: [],

  selectedPathId: null,
  playbackStepIndex: 0,
  isPlayingPath: false,
  selectedNodeId: null,
  selectedEdgeId: null,
  selectedFinding: null,
  inspectorTab: "why",
  layoutDirection: "LR",
  activeFilters: { ...DEFAULT_FILTERS },

  selectedControlIds: [],
  frozenPositions: null,

  toggleTheme: () => {
    const next = get().theme === "dark" ? "light" : "dark";
    applyThemeClass(next);
    set({ theme: next });
  },

  setActiveView: (view) => set({ activeView: view }),
  setInspectorTab: (tab) => set({ inspectorTab: tab }),
  setLayoutDirection: (dir) => set({ layoutDirection: dir, frozenPositions: null }),

  toggleFilter: (filter) =>
    set((s) => ({
      activeFilters: { ...s.activeFilters, [filter]: !s.activeFilters[filter] },
    })),

  selectPath: (pathId) =>
    set({
      selectedPathId: pathId,
      playbackStepIndex: 0,
      isPlayingPath: false,
      selectedEdgeId: null,
    }),

  setPlaybackStep: (step) => set({ playbackStepIndex: Math.max(0, step) }),
  setIsPlayingPath: (playing) => set({ isPlayingPath: playing }),

  selectNode: (nodeId) =>
    set({ selectedNodeId: nodeId, selectedEdgeId: null, inspectorTab: "why" }),

  selectEdge: (edgeId) =>
    set({ selectedEdgeId: edgeId, selectedNodeId: null, inspectorTab: "evidence" }),

  selectFinding: (finding) =>
    set((s) => {
      const linkedPath =
        finding && typeof finding.evidence?.path_id === "string"
          ? finding.evidence.path_id
          : s.selectedPathId;
      return {
        selectedFinding: finding,
        selectedEdgeId: null,
        selectedNodeId: null,
        selectedPathId: linkedPath,
        inspectorTab: "why",
        activeView: "workbench",
      };
    }),

  setViewMode: (mode) => set({ viewMode: mode }),
  setFrozenPositions: (positions) => set({ frozenPositions: positions }),
  clearError: () => set({ engineError: null }),

  pushToast: (message, tone = "info") => {
    const id = `toast-${++toastSeq}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, tone }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 4500);
  },

  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  reopenRecentRun: (id) => {
    const rec = get().recentRuns.find((r) => r.id === id);
    if (!rec) return;
    const optimalControls = rec.bundle.report.remediation.selected_control_ids;
    const firstPath = rec.bundle.report.graph.paths[0]?.path_id ?? null;
    set({
      artifactName: rec.name,
      rawPlanBytes: rec.rawPlanBytes,
      bundle: rec.bundle,
      simulatedBundle: rec.bundle,
      viewMode: "current",
      importedHashStatus: "NONE",
      importedStatusNote: null,
      selectedControlIds: [...optimalControls],
      selectedPathId: firstPath,
      playbackStepIndex: 0,
      isPlayingPath: false,
      selectedNodeId: null,
      selectedEdgeId: null,
      selectedFinding: rec.bundle.report.findings[0] ?? null,
      frozenPositions: null,
      activeView: "workbench",
    });
    get().pushToast(`Reopened '${rec.name}' from local session history.`, "info");
  },

  bootEngine: async () => {
    if (get().engineStatus === "ready" || get().engineStatus === "loading") return;
    set({ engineStatus: "loading", engineError: null });
    try {
      const loc = window.location;
      const baseUrl =
        loc.pathname.endsWith("/") || /\.html?$/i.test(loc.pathname)
          ? new URL("./", loc.href).href
          : `${loc.origin}${loc.pathname}/`;
      const info = await pyodideClient.initEngine(baseUrl, (ev) => {
        set((s) => ({ pipelineStages: mergeStageEvent(s.pipelineStages, ev) }));
      });
      set({
        engineStatus: "ready",
        coreVersion: info.coreVersion,
        pythonVersion: info.pythonVersion,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to initialize Pyodide WASM engine.";
      set((s) => ({
        engineStatus: "error",
        engineError: msg,
        pipelineStages: failActiveStage(s.pipelineStages, msg),
      }));
    }
  },

  runPreflightForBytes: async (name, bytes) => {
    set({
      busy: true,
      engineError: null,
      pipelineStages: buildPendingAnalysisStages(name, bytes.byteLength).slice(0, 4),
    });
    try {
      if (get().engineStatus !== "ready") {
        await get().bootEngine();
      } else {
        set((s) => ({
          pipelineStages: mergeStageEvent(s.pipelineStages, {
            stageId: "wasm_boot",
            order: 1,
            label: "Offline WASM Engine",
            status: "COMPLETED",
            summary: "Pyodide WASM engine ready.",
          }),
        }));
      }
      const pre = await pyodideClient.preflightPlan(bytes, undefined, (ev) => {
        set((s) => ({ pipelineStages: mergeStageEvent(s.pipelineStages, ev) }));
      });
      set({
        artifactName: name,
        rawPlanBytes: bytes,
        preflight: pre,
        busy: false,
      });
      get().pushToast(
        `Preflight passed for '${name}' (${pre.redacted_count} redacted, ${pre.unknown_count} unknown).`,
        "success"
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Preflight validation failed.";
      set((s) => ({
        busy: false,
        engineError: msg,
        pipelineStages: failActiveStage(s.pipelineStages, msg),
      }));
      get().pushToast(msg, "error");
    }
  },

  analyzeRawBytes: async (name, bytes) => {
    set({
      busy: true,
      engineError: null,
      pipelineStages: buildPendingAnalysisStages(name, bytes.byteLength),
    });
    try {
      if (get().engineStatus !== "ready") {
        await get().bootEngine();
      } else {
        set((s) => ({
          pipelineStages: mergeStageEvent(s.pipelineStages, {
            stageId: "wasm_boot",
            order: 1,
            label: "Offline WASM Engine",
            status: "COMPLETED",
            summary: "Pyodide WASM engine ready.",
          }),
        }));
      }
      const tfx = get().telemetryFixture;
      const cfg = tfx ? { telemetry_fixture: tfx } : undefined;
      const bundle = await pyodideClient.analyzePlan(bytes, cfg, (ev) => {
        set((s) => ({ pipelineStages: mergeStageEvent(s.pipelineStages, ev) }));
      });
      const optimalControls = bundle.report.remediation.selected_control_ids;
      const firstPath = bundle.report.graph.paths[0]?.path_id ?? null;
      const runRecord: RecentRunRecord = {
        id: `${bundle.manifest.report_sha256.slice(0, 12)}-${Date.now()}`,
        name,
        inputSha256: bundle.manifest.input_sha256,
        reportSha256: bundle.manifest.report_sha256,
        confirmedCount: bundle.summary.confirmed_path_count ?? 0,
        totalFindings: bundle.summary.total_findings,
        timestamp: bundle.manifest.timestamp,
        rawPlanBytes: bytes,
        bundle,
      };
      set((s) => ({
        artifactName: name,
        rawPlanBytes: bytes,
        bundle,
        simulatedBundle: bundle,
        viewMode: "current",
        importedHashStatus: "NONE",
        importedStatusNote: null,
        selectedControlIds: [...optimalControls],
        selectedPathId: firstPath,
        playbackStepIndex: 0,
        isPlayingPath: false,
        selectedNodeId: null,
        selectedEdgeId: null,
        selectedFinding: bundle.report.findings[0] ?? null,
        frozenPositions: null,
        activeView: "workbench",
        busy: false,
        recentRuns: [runRecord, ...s.recentRuns.filter((r) => r.name !== name)].slice(0, 8),
      }));
      get().pushToast(
        `Analysis completed: ${bundle.summary.total_findings} finding(s), ${bundle.summary.confirmed_path_count ?? 0} confirmed path(s).`,
        "success"
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Analysis failed.";
      set((s) => ({
        busy: false,
        engineError: msg,
        pipelineStages: failActiveStage(s.pipelineStages, msg),
      }));
      get().pushToast(msg, "error");
    }
  },

  loadDemoScenario: async (scenarioFile, displayName) => {
    set({
      busy: true,
      engineError: null,
      pipelineStages: buildPendingAnalysisStages(displayName, 0),
    });
    try {
      const baseUrl = new URL("./", window.location.href).href;
      const resp = await fetch(`${baseUrl}scenarios/${scenarioFile}`);
      if (!resp.ok) {
        throw new Error(`Unable to fetch local scenario '${scenarioFile}'.`);
      }
      const bytes = new Uint8Array(await resp.arrayBuffer());
      set({
        pipelineStages: buildPendingAnalysisStages(displayName, bytes.byteLength),
      });
      const pre = await (async () => {
        if (get().engineStatus !== "ready") {
          await get().bootEngine();
        }
        return pyodideClient.preflightPlan(bytes, undefined, (ev) => {
          set((s) => ({ pipelineStages: mergeStageEvent(s.pipelineStages, ev) }));
        });
      })();
      set({ preflight: pre });
      await get().analyzeRawBytes(displayName, bytes);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load demo scenario.";
      set((s) => ({
        busy: false,
        engineError: msg,
        pipelineStages: failActiveStage(s.pipelineStages, msg),
      }));
      get().pushToast(msg, "error");
    }
  },

  toggleRemediationControl: async (controlId) => {
    const { rawPlanBytes, selectedControlIds, bundle, telemetryFixture } = get();
    if (!rawPlanBytes || !bundle) return;
    const exists = selectedControlIds.includes(controlId);
    const next = exists
      ? selectedControlIds.filter((c) => c !== controlId)
      : [...selectedControlIds, controlId];

    set({ selectedControlIds: next, busy: true, engineError: null });
    try {
      const sim = await pyodideClient.simulateRemediation(
        rawPlanBytes,
        next,
        telemetryFixture ? { telemetry_fixture: telemetryFixture } : undefined
      );
      set({
        simulatedBundle: sim,
        viewMode: "simulated",
        busy: false,
      });
      get().pushToast(
        `Simulated ${next.length} control(s): ${sim.report.remediation.broken_path_ids.length} path(s) severed (simulation only).`,
        "info"
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Simulation failed.";
      set({ busy: false, engineError: msg });
      get().pushToast(msg, "error");
    }
  },

  resetRemediationControls: async () => {
    const { rawPlanBytes, bundle, telemetryFixture } = get();
    if (!bundle) return;
    const optimal = bundle.report.remediation.selected_control_ids;
    set({ selectedControlIds: [...optimal], viewMode: "current", simulatedBundle: bundle });
    if (rawPlanBytes && optimal.length > 0) {
      try {
        const sim = await pyodideClient.simulateRemediation(
          rawPlanBytes,
          optimal,
          telemetryFixture ? { telemetry_fixture: telemetryFixture } : undefined
        );
        set({ simulatedBundle: sim });
      } catch {
        // Keep current bundle simulated_graph cleanly
      }
    }
    get().pushToast("Reset controls to optimal solver set.", "info");
  },

  importCloudReport: async (reportBytes, manifestBytes) => {
    set({ busy: true, engineError: null });
    try {
      const res = await verifyCloudReportImport(reportBytes, manifestBytes);
      const firstPath = res.bundle.report.graph.paths[0]?.path_id ?? null;
      set({
        artifactName: `Cloud Import (${res.bundle.manifest.input_sha256.slice(0, 12)})`,
        rawPlanBytes: null,
        preflight: null,
        bundle: res.bundle,
        simulatedBundle: res.bundle,
        viewMode: "current",
        importedHashStatus: res.hashStatus,
        importedStatusNote: res.statusMessage,
        selectedControlIds: [...res.bundle.report.remediation.selected_control_ids],
        selectedPathId: firstPath,
        playbackStepIndex: 0,
        isPlayingPath: false,
        selectedNodeId: null,
        selectedEdgeId: null,
        selectedFinding: res.bundle.report.findings[0] ?? null,
        frozenPositions: null,
        activeView: "workbench",
        busy: false,
      });
      get().pushToast(
        res.hashStatus === "VERIFIED"
          ? "Report SHA-256 verified against manifest.json."
          : res.hashStatus === "HASH_MISMATCH"
            ? "Warning: Report SHA-256 mismatch detected."
            : "Imported report.json without manifest.",
        res.hashStatus === "HASH_MISMATCH" ? "error" : "success"
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to import Cloud report.";
      set({ busy: false, engineError: msg });
      get().pushToast(msg, "error");
    }
  },

  setTelemetryFixture: async (name, fixture) => {
    set({ telemetryName: name, telemetryFixture: fixture });
    get().pushToast(`Loaded synthetic telemetry fixture '${name}'.`, "success");
    const { rawPlanBytes, artifactName, activeView } = get();
    if (rawPlanBytes && activeView !== "intake") {
      await get().analyzeRawBytes(artifactName, rawPlanBytes);
    }
  },

  clearTelemetryFixture: async () => {
    set({ telemetryName: null, telemetryFixture: null });
    get().pushToast("Cleared telemetry fixture; Detection Matrix resets to NOT_EVALUATED.", "info");
    const { rawPlanBytes, artifactName, activeView } = get();
    if (rawPlanBytes && activeView !== "intake") {
      await get().analyzeRawBytes(artifactName, rawPlanBytes);
    }
  },
}));

export function getClassificationLabel(c: Classification): string {
  if (c === "CONFIRMED_IN_MODEL") return "Confirmed in Model";
  if (c === "POTENTIAL") return "Potential";
  return "Indeterminate";
}
