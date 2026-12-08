import { useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useBlastGraphStore } from "../../app/store";
import type { GraphEdgeData } from "../../shared/types/reportSchema";
import { BlastGraphNode, SubnetFrameNode, VpcFrameNode } from "./CustomNodes";
import { computeBlastGraphLayout } from "./elkLayout";

const NODE_TYPES = {
  blastNode: BlastGraphNode,
  vpcFrame: VpcFrameNode,
  subnetFrame: SubnetFrameNode,
};

interface CanvasProps {
  freezeForSimulation?: boolean;
}

function InnerAttackGraphCanvas({ freezeForSimulation = false }: CanvasProps) {
  const bundle = useBlastGraphStore((s) => s.bundle);
  const simulatedBundle = useBlastGraphStore((s) => s.simulatedBundle);
  const viewMode = useBlastGraphStore((s) => s.viewMode);
  const selectedPathId = useBlastGraphStore((s) => s.selectedPathId);
  const playbackStepIndex = useBlastGraphStore((s) => s.playbackStepIndex);
  const isPlayingPath = useBlastGraphStore((s) => s.isPlayingPath);
  const layoutDirection = useBlastGraphStore((s) => s.layoutDirection);
  const activeFilters = useBlastGraphStore((s) => s.activeFilters);
  const frozenPositions = useBlastGraphStore((s) => s.frozenPositions);

  const selectNode = useBlastGraphStore((s) => s.selectNode);
  const selectEdge = useBlastGraphStore((s) => s.selectEdge);
  const setPlaybackStep = useBlastGraphStore((s) => s.setPlaybackStep);
  const setIsPlayingPath = useBlastGraphStore((s) => s.setIsPlayingPath);
  const setFrozenPositions = useBlastGraphStore((s) => s.setFrozenPositions);

  const { fitView } = useReactFlow();
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [layoutReady, setLayoutReady] = useState(false);
  const measuredRef = useRef<Record<string, { width: number; height: number }>>({});

  const activePath = useMemo(
    () => bundle?.report.graph.paths.find((p) => p.path_id === selectedPathId) ?? null,
    [bundle, selectedPathId]
  );

  const activeStepEdgeId = useMemo(() => {
    if (!activePath || activePath.edge_ids.length === 0) return null;
    const clamped = Math.min(playbackStepIndex, activePath.edge_ids.length - 1);
    return activePath.edge_ids[clamped] ?? null;
  }, [activePath, playbackStepIndex]);

  const severedEdgeIds = useMemo(() => {
    if (!bundle) return new Set<string>();
    const simGraph =
      simulatedBundle?.report.remediation.simulated_graph ??
      bundle.report.remediation.simulated_graph;
    const explicitBlocked = new Set((simGraph.simulated_blocked_edges ?? []).map((b) => b.id));
    if (explicitBlocked.size > 0) return explicitBlocked;
    const simEdgeIds = new Set(simGraph.edges.map((e) => e.id));
    return new Set(
      bundle.report.graph.edges.filter((e) => !simEdgeIds.has(e.id)).map((e) => e.id)
    );
  }, [bundle, simulatedBundle]);

  // Playback timer for path stepper
  useEffect(() => {
    if (!isPlayingPath || !activePath || activePath.edge_ids.length === 0) return;
    const timer = setInterval(() => {
      const current = useBlastGraphStore.getState().playbackStepIndex;
      const next = (current + 1) % activePath.edge_ids.length;
      setPlaybackStep(next);
      const nextEdgeId = activePath.edge_ids[next];
      if (nextEdgeId) {
        selectEdge(nextEdgeId);
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [isPlayingPath, activePath, setPlaybackStep, selectEdge]);

  // Two-pass ELK layout effect (with optional frozen coordinate reuse for diff mode)
  useEffect(() => {
    let cancelled = false;
    if (!bundle) return;

    async function runLayout() {
      const result = await computeBlastGraphLayout({
        nodes: bundle!.report.graph.nodes,
        edges: bundle!.report.graph.edges,
        blockedEdges: bundle!.report.graph.blocked_edges,
        containers: bundle!.report.graph.containers,
        paths: bundle!.report.graph.paths,
        selectedPathId,
        activeStepEdgeId,
        severedEdgeIds,
        viewMode: freezeForSimulation ? "simulated" : viewMode,
        direction: layoutDirection,
        filters: activeFilters,
        measuredSizes: measuredRef.current,
        frozenPositions: freezeForSimulation || viewMode === "simulated" ? frozenPositions : null,
      });

      if (cancelled) return;
      setNodes(result.nodes);
      setEdges(result.edges);
      setLayoutReady(true);

      if (!frozenPositions) {
        setFrozenPositions(result.computedPositions);
      }
      requestAnimationFrame(() => {
        if (!cancelled) {
          fitView({ padding: 0.16, duration: 250 });
        }
      });
    }

    runLayout().catch(() => {
      if (!cancelled) setLayoutReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [
    bundle,
    simulatedBundle,
    viewMode,
    freezeForSimulation,
    selectedPathId,
    activeStepEdgeId,
    severedEdgeIds,
    layoutDirection,
    activeFilters,
    frozenPositions,
    setFrozenPositions,
    fitView,
  ]);

  if (!bundle) return null;

  return (
    <div
      id="blastgraph-canvas-wrapper"
      className="relative h-full w-full bg-slate-50 dark:bg-slate-950"
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        onNodeClick={(_ev, node) => {
          if (node.type === "blastNode") {
            selectNode(node.id);
          }
        }}
        onEdgeClick={(_ev, edge) => {
          const rel = (edge.data as { rel?: GraphEdgeData } | undefined)?.rel;
          if (rel) {
            selectEdge(rel.id);
          } else {
            selectEdge(edge.id);
          }
        }}
        fitView
        minZoom={0.25}
        maxZoom={1.8}
        className={`transition-opacity duration-200 ${layoutReady ? "opacity-100" : "opacity-0"}`}
      >
        <Background gap={18} size={1} color="#334155" />
        <Controls className="!border-slate-700 !bg-slate-900 !text-slate-200" />
        <MiniMap
          pannable
          zoomable
          nodeColor={(n) => {
            if (n.type === "vpcFrame") return "#1e293b";
            if (n.type === "subnetFrame") return "#334155";
            return "#38bdf8";
          }}
          className="!border !border-slate-700 !bg-slate-900/90"
        />
      </ReactFlow>

      {/* Accessible Semantic Edge Legend (color + label, never color-only) */}
      <div
        aria-label="Graph edge semantics legend"
        className="pointer-events-none absolute top-3 right-3 z-10 hidden flex-wrap items-center gap-2 rounded-md border border-slate-300/80 bg-white/90 px-2.5 py-1.5 text-[10px] font-medium backdrop-blur sm:flex dark:border-slate-700/80 dark:bg-slate-900/90"
      >
        <span className="flex items-center gap-1 text-rose-500">
          <span className="inline-block h-0.5 w-3 bg-rose-500" /> Confirmed
        </span>
        <span className="flex items-center gap-1 text-amber-500">
          <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-amber-500" /> Potential
        </span>
        <span className="flex items-center gap-1 text-slate-400">
          <span className="inline-block h-0.5 w-3 border-t-2 border-dotted border-slate-400" /> Indeterminate
        </span>
        <span className="flex items-center gap-1 text-emerald-500">
          <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-emerald-500" /> Simulated Blocked
        </span>
      </div>

      {/* Path Playback Stepper */}
      {activePath && activePath.edge_ids.length > 0 && (
        <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-slate-300 bg-white/95 px-3 py-1.5 shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
          <span className="font-mono text-[11px] font-semibold text-cyan-600 dark:text-cyan-400">
            {activePath.path_id}
          </span>
          <button
            type="button"
            aria-label="Previous hop"
            onClick={() => {
              const prev = Math.max(0, playbackStepIndex - 1);
              setPlaybackStep(prev);
              const eid = activePath.edge_ids[prev];
              if (eid) selectEdge(eid);
            }}
            className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[82px] text-center font-mono text-xs text-slate-700 dark:text-slate-200">
            Hop {Math.min(playbackStepIndex + 1, activePath.edge_ids.length)} of{" "}
            {activePath.edge_ids.length}
          </span>
          <button
            type="button"
            aria-label="Next hop"
            onClick={() => {
              const next = Math.min(activePath.edge_ids.length - 1, playbackStepIndex + 1);
              setPlaybackStep(next);
              const eid = activePath.edge_ids[next];
              if (eid) selectEdge(eid);
            }}
            className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-800"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={isPlayingPath ? "Pause path playback" : "Play path playback"}
            onClick={() => setIsPlayingPath(!isPlayingPath)}
            className="flex items-center gap-1 rounded bg-cyan-600 px-2 py-1 text-xs font-medium text-white hover:bg-cyan-500"
          >
            {isPlayingPath ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlayingPath ? "Pause" : "Play"}</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function AttackGraphCanvas({ freezeForSimulation = false }: CanvasProps) {
  return (
    <ReactFlowProvider>
      <InnerAttackGraphCanvas freezeForSimulation={freezeForSimulation} />
    </ReactFlowProvider>
  );
}
