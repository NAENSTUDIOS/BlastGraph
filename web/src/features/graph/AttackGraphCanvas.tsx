import { useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import { ChevronLeft, ChevronRight, Flame, GitBranch, Pause, Play, Search, Table2 } from "lucide-react";
import { useBlastGraphStore } from "../../app/store";
import { computeBlastRadiusCone } from "../../shared/utils/graphIntelligence";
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
  const theme = useBlastGraphStore((s) => s.theme);
  const bundle = useBlastGraphStore((s) => s.bundle);
  const simulatedBundle = useBlastGraphStore((s) => s.simulatedBundle);
  const viewMode = useBlastGraphStore((s) => s.viewMode);
  const selectedPathId = useBlastGraphStore((s) => s.selectedPathId);
  const selectedNodeId = useBlastGraphStore((s) => s.selectedNodeId);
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

  const { fitView, setCenter, getNodes } = useReactFlow();
  const nodesInitialized = useNodesInitialized();
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [layoutReady, setLayoutReady] = useState(false);
  const [canvasMode, setCanvasMode] = useState<"graph" | "table">("graph");
  const [searchQuery, setSearchQuery] = useState("");
  const [chokeOnly, setChokeOnly] = useState(false);
  const measuredRef = useRef<Record<string, { width: number; height: number }>>({});
  const [measureVersion, setMeasureVersion] = useState(0);

  const blastCone = useMemo(
    () => (bundle ? computeBlastRadiusCone(selectedNodeId, bundle.report.graph.edges) : null),
    [bundle, selectedNodeId],
  );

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
        selectedNodeId,
        chokeOnly,
        activeStepEdgeId,
        severedEdgeIds,
        viewMode: freezeForSimulation ? "simulated" : viewMode,
        direction: layoutDirection,
        theme,
        filters: activeFilters,
        measuredSizes: measuredRef.current,
        frozenPositions: freezeForSimulation || viewMode === "simulated" ? frozenPositions : null,
      });

      if (cancelled) return;
      setNodes(result.nodes);
      setEdges(result.edges);
      setLayoutReady(true);

      const expectedNodeIds = bundle!.report.graph.nodes.map((n) => n.id);
      const hasAllMeasured =
        expectedNodeIds.length > 0 &&
        expectedNodeIds.every((id) => Boolean(measuredRef.current[id]));

      if (!frozenPositions && hasAllMeasured) {
        setFrozenPositions(result.computedPositions);
      }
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
    selectedNodeId,
    chokeOnly,
    activeStepEdgeId,
    severedEdgeIds,
    layoutDirection,
    theme,
    activeFilters,
    frozenPositions,
    setFrozenPositions,
    measureVersion,
    fitView,
  ]);

  // Measure actual DOM node sizes via React Flow once initialized, then allow deterministic freezing
  useEffect(() => {
    if (!nodesInitialized || !layoutReady || canvasMode !== "graph") return;
    const rfNodes = getNodes();
    let changed = false;
    const nextMeasured: Record<string, { width: number; height: number }> = {
      ...measuredRef.current,
    };
    for (const rn of rfNodes) {
      if (rn.type !== "blastNode") continue;
      const w = rn.measured?.width;
      const h = rn.measured?.height;
      if (typeof w === "number" && typeof h === "number" && w > 0 && h > 0) {
        const prev = nextMeasured[rn.id];
        if (!prev || Math.abs(prev.width - w) > 1 || Math.abs(prev.height - h) > 1) {
          nextMeasured[rn.id] = { width: Math.ceil(w), height: Math.ceil(h) };
          changed = true;
        }
      }
    }
    if (changed) {
      measuredRef.current = nextMeasured;
      setMeasureVersion((v) => v + 1);
    }
  }, [nodesInitialized, layoutReady, canvasMode, getNodes, nodes.length]);

  // Re-fit deterministically once ReactFlow measures nodes and on container resize
  useEffect(() => {
    if (!nodesInitialized || !layoutReady || nodes.length === 0 || canvasMode !== "graph") {
      return;
    }
    const id = requestAnimationFrame(() => {
      fitView({ padding: 0.08, maxZoom: 1.08, duration: 0 });
    });
    return () => cancelAnimationFrame(id);
  }, [nodesInitialized, layoutReady, nodes.length, canvasMode, fitView, selectedPathId, layoutDirection]);

  useEffect(() => {
    const el = canvasWrapperRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let frame = 0;
    const obs = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (nodes.length > 0) {
          fitView({ padding: 0.08, maxZoom: 1.08, duration: 0 });
        }
      });
    });
    obs.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      obs.disconnect();
    };
  }, [nodes.length, fitView]);

  if (!bundle) return null;

  const q = searchQuery.trim().toLowerCase();
  const matchingNodes = q
    ? bundle.report.graph.nodes.filter(
        (n) =>
          n.label.toLowerCase().includes(q) ||
          n.resource_address.toLowerCase().includes(q) ||
          n.resource_type.toLowerCase().includes(q)
      )
    : [];

  function jumpToNode(nodeId: string) {
    selectNode(nodeId);
    const rfNode = nodes.find((n) => n.id === nodeId);
    if (rfNode && canvasMode === "graph") {
      setCenter(rfNode.position.x + 110, rfNode.position.y + 40, { zoom: 1.05, duration: 250 });
    }
  }

  return (
    <div className="obsidian-canvas-grid flex h-full min-h-0 flex-1 flex-col">
      {/* Graph Toolbar: Search + Visual/Accessible Table Switch + Semantic Legend */}
      <div className="obsidian-panel flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              aria-label="Search graph nodes and resources"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find node, resource, type..."
              className="min-h-[32px] w-[195px] rounded border border-slate-300 bg-white py-1 pr-2.5 pl-8 text-xs text-slate-900 sm:w-[220px] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {q && matchingNodes.length > 0 && (
            <button
              type="button"
              onClick={() => jumpToNode(matchingNodes[0].id)}
              className="min-h-[30px] rounded border border-cyan-600/40 bg-cyan-500/10 px-2 py-1 font-mono text-[11px] font-semibold text-cyan-800 hover:bg-cyan-500/20 dark:text-cyan-300"
            >
              Select: {matchingNodes[0].label} ({matchingNodes.length})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setChokeOnly((c) => !c)}
            aria-pressed={chokeOnly}
            className={`flex min-h-[30px] items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium ${
              chokeOnly
                ? "border-amber-500 bg-amber-600 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>Choke Points</span>
          </button>

          <div
            role="tablist"
            aria-label="Topology view representation"
            className="flex rounded border border-slate-300 bg-slate-100 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-950"
          >
            <button
              type="button"
              role="tab"
              aria-selected={canvasMode === "graph"}
              onClick={() => setCanvasMode("graph")}
              className={`flex min-h-[28px] items-center gap-1 rounded px-2 py-1 font-medium ${
                canvasMode === "graph"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span>Graph</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={canvasMode === "table"}
              onClick={() => setCanvasMode("table")}
              className={`flex min-h-[28px] items-center gap-1 rounded px-2 py-1 font-medium ${
                canvasMode === "table"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span>Accessible Table</span>
            </button>
          </div>
        </div>
      </div>

      {/* Responsive Semantic Edge Legend (always visible across desktop, tablet, and phone) */}
      <div
        aria-label="Graph edge semantics legend"
        className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-medium dark:border-slate-800 dark:bg-slate-950"
      >
        <span className="flex items-center gap-1 text-rose-700 dark:text-rose-400">
          <span className="inline-block h-0.5 w-3 bg-rose-600 dark:bg-rose-400" /> Confirmed
        </span>
        <span className="flex items-center gap-1 text-amber-800 dark:text-amber-400">
          <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-amber-600 dark:border-amber-400" />{" "}
          Potential
        </span>
        <span className="flex items-center gap-1.5 text-sky-700 dark:text-sky-300">
          <span className="inline-block h-0.5 w-3 border-t-2 border-dotted border-sky-600 dark:border-sky-400" />{" "}
          Indeterminate
        </span>
        <span className="flex items-center gap-1 text-emerald-800 dark:text-emerald-400">
          <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-emerald-600 dark:border-emerald-400" />{" "}
          Simulated Blocked
        </span>
      </div>

      {canvasMode === "table" ? (
        /* Accessible Tabular Alternative to Visual Attack Graph */
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 text-xs">
          <section>
            <h3 className="mb-2 text-xs font-bold tracking-wider text-slate-700 uppercase dark:text-slate-300">
              Modeled Graph Nodes ({bundle.report.graph.nodes.length})
            </h3>
            <div className="overflow-x-auto rounded border border-slate-300 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full border-collapse text-left">
                <thead className="border-b border-slate-200 bg-slate-100 text-[11px] text-slate-700 uppercase dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  <tr>
                    <th scope="col" className="px-3 py-2">Resource</th>
                    <th scope="col" className="px-3 py-2">Type</th>
                    <th scope="col" className="px-3 py-2">VPC / Subnet</th>
                    <th scope="col" className="px-3 py-2">Flags</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {bundle.report.graph.nodes
                    .filter(
                      (n) =>
                        !q ||
                        n.label.toLowerCase().includes(q) ||
                        n.resource_address.toLowerCase().includes(q) ||
                        n.resource_type.toLowerCase().includes(q)
                    )
                    .map((n) => (
                      <tr
                        key={n.id}
                        tabIndex={0}
                        onClick={() => selectNode(n.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            selectNode(n.id);
                          }
                        }}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <td className="px-3 py-2 font-mono font-semibold text-cyan-800 dark:text-cyan-300">
                          {n.label}
                        </td>
                        <td className="px-3 py-2 font-mono">{n.resource_type}</td>
                        <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-400">
                          {n.vpc_id ?? "—"} / {n.subnet_id ?? "—"}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px]">
                          {[
                            n.is_entry ? "ENTRY" : "",
                            n.is_critical ? "CRITICAL" : "",
                            n.unknown ? "UNKNOWN" : "",
                            n.sensitive ? "SENSITIVE" : "",
                          ]
                            .filter(Boolean)
                            .join(", ") || "STANDARD"}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-xs font-bold tracking-wider text-slate-700 uppercase dark:text-slate-300">
              Modeled Attack &amp; Blocked Edges ({bundle.report.graph.edges.length} active /{" "}
              {bundle.report.graph.blocked_edges.length} blocked)
            </h3>
            <div className="overflow-x-auto rounded border border-slate-300 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full border-collapse text-left">
                <thead className="border-b border-slate-200 bg-slate-100 text-[11px] text-slate-700 uppercase dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  <tr>
                    <th scope="col" className="px-3 py-2">Edge ID</th>
                    <th scope="col" className="px-3 py-2">Relation</th>
                    <th scope="col" className="px-3 py-2">Classification</th>
                    <th scope="col" className="px-3 py-2">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {[...bundle.report.graph.edges, ...bundle.report.graph.blocked_edges]
                    .filter(
                      (e) =>
                        !q ||
                        e.id.toLowerCase().includes(q) ||
                        e.evidence_summary.toLowerCase().includes(q)
                    )
                    .map((e) => {
                      const simBlocked =
                        (freezeForSimulation || viewMode === "simulated") &&
                        severedEdgeIds.has(e.id);
                      return (
                        <tr
                          key={e.id}
                          tabIndex={0}
                          onClick={() => selectEdge(e.id)}
                          onKeyDown={(ev) => {
                            if (ev.key === "Enter" || ev.key === " ") {
                              ev.preventDefault();
                              selectEdge(e.id);
                            }
                          }}
                          className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        >
                          <td className="px-3 py-2 font-mono text-cyan-800 dark:text-cyan-300">
                            <div className="break-all sm:break-normal" title={e.id}>
                              {e.id.replace(/->/g, " → ")}
                            </div>
                          </td>
                          <td className="px-3 py-2 font-mono">{e.relation_type}</td>
                          <td className="px-3 py-2 font-mono">{e.classification}</td>
                          <td className="px-3 py-2 font-mono font-semibold">
                            {simBlocked ? "SIMULATED_BLOCKED" : e.decision}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Docked Non-Occluding Hop Playback Scrubber above Canvas */}
          {activePath && activePath.edge_ids.length > 0 && (() => {
            const idx = Math.min(playbackStepIndex, activePath.edge_ids.length - 1);
            const curEdgeId = activePath.edge_ids[idx];
            const curEdge = bundle.report.graph.edges.find((e) => e.id === curEdgeId);
            const hopPct = Math.round(((idx + 1) / activePath.edge_ids.length) * 100);
            const protoOrAction = curEdge?.action ?? (curEdge?.port ? `${(curEdge.protocol ?? "tcp").toUpperCase()} ${curEdge.port}` : curEdge?.relation_type ?? "");
            return (
              <div
                aria-label="Attack path hop playback"
                className="obsidian-panel shrink-0 border-b px-3 py-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 whitespace-nowrap font-mono text-[11px] font-bold text-cyan-700 dark:text-cyan-300">
                      {activePath.path_id}
                    </span>
                    <span className="tabular-nums shrink-0 whitespace-nowrap font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                      Hop {idx + 1} of {activePath.edge_ids.length}
                    </span>
                    {curEdge && (
                      <span className="hidden truncate font-mono text-[10px] text-slate-600 sm:inline dark:text-slate-400">
                        {curEdge.source_id} → {curEdge.target_id} [{protoOrAction}]
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Previous hop"
                      onClick={() => {
                        const prev = Math.max(0, playbackStepIndex - 1);
                        setPlaybackStep(prev);
                        const eid = activePath.edge_ids[prev];
                        if (eid) selectEdge(eid);
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded border border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next hop"
                      onClick={() => {
                        const next = Math.min(activePath.edge_ids.length - 1, playbackStepIndex + 1);
                        setPlaybackStep(next);
                        const eid = activePath.edge_ids[next];
                        if (eid) selectEdge(eid);
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded border border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={isPlayingPath ? "Pause path playback" : "Play path playback"}
                      onClick={() => setIsPlayingPath(!isPlayingPath)}
                      className="flex min-h-[28px] items-center gap-1 rounded bg-cyan-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-cyan-600"
                    >
                      {isPlayingPath ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      <span>{isPlayingPath ? "Pause" : "Play"}</span>
                    </button>
                  </div>
                </div>
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-rose-600 dark:bg-rose-500"
                    style={{ width: `${hopPct}%` }}
                  />
                </div>
              </div>
            );
          })()}

          <div
            id="blastgraph-canvas-wrapper"
            ref={canvasWrapperRef}
            className="obsidian-canvas-grid relative min-h-[220px] sm:min-h-[260px] flex-1"
          >
            <ReactFlow
              colorMode={theme}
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
              fitViewOptions={{ padding: 0.1, maxZoom: 1.08 }}
              minZoom={0.2}
              maxZoom={1.8}
              className={`transition-opacity duration-200 ${layoutReady ? "opacity-100" : "opacity-0"}`}
            >
              <Background
                gap={18}
                size={1}
                color={theme === "dark" ? "rgba(148,163,184,0.16)" : "rgba(100,116,139,0.28)"}
              />
              <Controls
                position="top-right"
                className={
                  theme === "dark"
                    ? "!border-slate-700 !bg-[#0B101B] !text-slate-200"
                    : "!border-slate-300 !bg-white !text-slate-800"
                }
              />
              {!freezeForSimulation && (
                <MiniMap
                  pannable
                  zoomable
                  position="bottom-right"
                  nodeColor={(n) => {
                    if (n.type === "vpcFrame") return theme === "dark" ? "#1e293b" : "#cbd5e1";
                    if (n.type === "subnetFrame") return theme === "dark" ? "#334155" : "#94a3b8";
                    return theme === "dark" ? "#38bdf8" : "#0284c7";
                  }}
                  className={
                    theme === "dark"
                      ? "!hidden lg:!block !h-20 !w-32 !border !border-slate-700 !bg-[#0B101B]/95"
                      : "!hidden lg:!block !h-20 !w-32 !border !border-slate-300 !bg-white/95"
                  }
                />
              )}
            </ReactFlow>

            {/* Blast-Radius Cone Status Indicator when a node is selected */}
            {selectedNodeId && blastCone && (
              <div className="obsidian-panel absolute top-3 left-3 z-10 flex items-center gap-2 rounded-md border px-2.5 py-1.5 font-mono text-[11px] shadow-md">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                <span>
                  Blast Cone: {blastCone.downstreamNodes.size} downstream · {blastCone.upstreamNodes.size} upstream
                </span>
                <button
                  type="button"
                  onClick={() => selectNode(null)}
                  className="text-cyan-700 underline dark:text-cyan-300"
                >
                  Reset
                </button>
              </div>
            )}
          </div>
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
