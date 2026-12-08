import { create } from "zustand";
import type {
  AnalysisBundle,
  Classification,
  FindingData,
  PreflightResult,
} from "../shared/types/reportSchema";
import { verifyCloudReportImport } from "../shared/utils/reportVerification";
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
  preflight: PreflightResult | null;
  bundle: AnalysisBundle | null;
  simulatedBundle: AnalysisBundle | null;
  viewMode: "current" | "simulated";
  importedHashStatus: "NONE" | "VERIFIED" | "UNVERIFIED_NO_MANIFEST" | "HASH_MISMATCH";
  importedStatusNote: string | null;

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
  preflight: null,
  bundle: null,
  simulatedBundle: null,
  viewMode: "current",
  importedHashStatus: "NONE",
  importedStatusNote: null,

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

  bootEngine: async () => {
    if (get().engineStatus === "ready" || get().engineStatus === "loading") return;
    set({ engineStatus: "loading", engineError: null });
    try {
      const baseUrl = new URL("./", window.location.href).href;
      const info = await pyodideClient.initEngine(baseUrl);
      set({
        engineStatus: "ready",
        coreVersion: info.coreVersion,
        pythonVersion: info.pythonVersion,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to initialize Pyodide WASM engine.";
      set({ engineStatus: "error", engineError: msg });
    }
  },

  runPreflightForBytes: async (name, bytes) => {
    set({ busy: true, engineError: null });
    try {
      if (get().engineStatus !== "ready") {
        await get().bootEngine();
      }
      const pre = await pyodideClient.preflightPlan(bytes);
      set({
        artifactName: name,
        rawPlanBytes: bytes,
        preflight: pre,
        busy: false,
      });
    } catch (err) {
      set({
        busy: false,
        engineError: err instanceof Error ? err.message : "Preflight validation failed.",
      });
    }
  },

  analyzeRawBytes: async (name, bytes) => {
    set({ busy: true, engineError: null });
    try {
      if (get().engineStatus !== "ready") {
        await get().bootEngine();
      }
      const bundle = await pyodideClient.analyzePlan(bytes);
      const optimalControls = bundle.report.remediation.selected_control_ids;
      const firstPath = bundle.report.graph.paths[0]?.path_id ?? null;
      set({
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
      });
    } catch (err) {
      set({
        busy: false,
        engineError: err instanceof Error ? err.message : "Analysis failed.",
      });
    }
  },

  loadDemoScenario: async (scenarioFile, displayName) => {
    set({ busy: true, engineError: null });
    try {
      const baseUrl = new URL("./", window.location.href).href;
      const resp = await fetch(`${baseUrl}scenarios/${scenarioFile}`);
      if (!resp.ok) {
        throw new Error(`Unable to fetch local scenario '${scenarioFile}'.`);
      }
      const bytes = new Uint8Array(await resp.arrayBuffer());
      const pre = await (async () => {
        if (get().engineStatus !== "ready") {
          await get().bootEngine();
        }
        return pyodideClient.preflightPlan(bytes);
      })();
      set({ preflight: pre });
      await get().analyzeRawBytes(displayName, bytes);
    } catch (err) {
      set({
        busy: false,
        engineError: err instanceof Error ? err.message : "Failed to load demo scenario.",
      });
    }
  },

  toggleRemediationControl: async (controlId) => {
    const { rawPlanBytes, selectedControlIds, bundle } = get();
    if (!rawPlanBytes || !bundle) return;
    const exists = selectedControlIds.includes(controlId);
    const next = exists
      ? selectedControlIds.filter((c) => c !== controlId)
      : [...selectedControlIds, controlId];

    set({ selectedControlIds: next, busy: true, engineError: null });
    try {
      const sim = await pyodideClient.simulateRemediation(rawPlanBytes, next);
      set({
        simulatedBundle: sim,
        viewMode: "simulated",
        busy: false,
      });
    } catch (err) {
      set({
        busy: false,
        engineError: err instanceof Error ? err.message : "Simulation failed.",
      });
    }
  },

  resetRemediationControls: async () => {
    const { rawPlanBytes, bundle } = get();
    if (!bundle) return;
    const optimal = bundle.report.remediation.selected_control_ids;
    set({ selectedControlIds: [...optimal], viewMode: "current", simulatedBundle: bundle });
    if (rawPlanBytes && optimal.length > 0) {
      try {
        const sim = await pyodideClient.simulateRemediation(rawPlanBytes, optimal);
        set({ simulatedBundle: sim });
      } catch {
        // Keep current bundle simulated_graph cleanly
      }
    }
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
    } catch (err) {
      set({
        busy: false,
        engineError: err instanceof Error ? err.message : "Failed to import Cloud report.",
      });
    }
  },
}));

export function getClassificationLabel(c: Classification): string {
  if (c === "CONFIRMED_IN_MODEL") return "Confirmed in Model";
  if (c === "POTENTIAL") return "Potential";
  return "Indeterminate";
}
