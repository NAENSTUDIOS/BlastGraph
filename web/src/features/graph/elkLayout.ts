import ELK, { type ElkNode } from "elkjs/lib/elk.bundled.js";
import type { Edge, Node } from "@xyflow/react";
import type {
  AttackPathData,
  GraphContainerData,
  GraphEdgeData,
  GraphNodeData,
} from "../../shared/types/reportSchema";
import type { LayerFilter, NodePosition } from "../../app/store";

const elk = new ELK();

export interface LayoutInput {
  nodes: GraphNodeData[];
  edges: GraphEdgeData[];
  blockedEdges: GraphEdgeData[];
  containers: GraphContainerData[];
  paths: AttackPathData[];
  selectedPathId: string | null;
  activeStepEdgeId: string | null;
  severedEdgeIds: Set<string>;
  viewMode: "current" | "simulated";
  direction: "LR" | "TB";
  filters: Record<LayerFilter, boolean>;
  measuredSizes: Record<string, { width: number; height: number }>;
  frozenPositions: Record<string, NodePosition> | null;
}

export interface LayoutOutput {
  nodes: Node[];
  edges: Edge[];
  computedPositions: Record<string, NodePosition>;
}

const DEFAULT_NODE_WIDTH = 228;
const DEFAULT_NODE_HEIGHT = 78;

function edgePassesFilter(edge: GraphEdgeData, filters: Record<LayerFilter, boolean>): boolean {
  if (!filters[edge.classification]) return false;
  if (edge.relation_type === "NETWORK_REACHABLE" && !filters.VPC) return false;
  if (
    (edge.relation_type === "CAN_ACCESS" ||
      edge.relation_type === "ASSUMES" ||
      edge.relation_type === "EXECUTES_AS" ||
      edge.relation_type === "TRUSTS") &&
    !filters.IAM
  ) {
    return false;
  }
  return true;
}

export async function computeBlastGraphLayout(input: LayoutInput): Promise<LayoutOutput> {
  const activePath = input.paths.find((p) => p.path_id === input.selectedPathId) ?? null;
  const highlightedNodeIds = new Set(activePath?.node_ids ?? []);
  const highlightedEdgeIds = new Set(activePath?.edge_ids ?? []);

  const visibleEdges = input.edges.filter((e) => edgePassesFilter(e, input.filters));

  // Build React Flow edges
  const flowEdges: Edge[] = visibleEdges.map((rel) => {
    const isSevered = input.viewMode === "simulated" && input.severedEdgeIds.has(rel.id);
    const isDimmed = activePath !== null && !highlightedEdgeIds.has(rel.id);
    const isActiveStep = input.activeStepEdgeId === rel.id;

    let stroke = "#64748B";
    let dasharray: string | undefined = "3 5";
    let animated = false;
    let labelSuffix = "";

    if (isSevered) {
      stroke = "#10B981";
      dasharray = "6 4";
      animated = false;
      labelSuffix = " [SIMULATED_BLOCKED]";
    } else if (rel.classification === "CONFIRMED_IN_MODEL") {
      stroke = "#EF4444";
      dasharray = undefined;
      animated = !isDimmed;
    } else if (rel.classification === "POTENTIAL") {
      stroke = "#F59E0B";
      dasharray = "6 4";
    } else {
      stroke = "#64748B";
      dasharray = "3 5";
    }

    const baseLabel = rel.action
      ? rel.action
      : rel.port
        ? `${rel.protocol ?? "tcp"}/${rel.port}`
        : rel.relation_type;

    return {
      id: rel.id,
      source: rel.source_id,
      target: rel.target_id,
      type: "smoothstep",
      animated,
      label: `${baseLabel}${labelSuffix}`,
      style: {
        stroke,
        strokeWidth: isActiveStep ? 3.5 : isDimmed ? 1.25 : 2.2,
        strokeDasharray: dasharray,
        opacity: isDimmed ? 0.22 : 1,
      },
      labelStyle: {
        fill: isSevered ? "#10B981" : "#e2e8f0",
        fontSize: 11,
        fontWeight: isActiveStep ? 700 : 500,
        fontFamily: "JetBrains Mono, monospace",
      },
      labelBgStyle: {
        fill: "#0f172a",
        fillOpacity: isDimmed ? 0.35 : 0.88,
      },
      data: { rel, isSevered },
    };
  });

  // If positions are frozen (diff simulation), reuse exact positions cleanly
  if (input.frozenPositions) {
    const flowNodes = buildFlowNodesFromPositions(
      input,
      input.frozenPositions,
      highlightedNodeIds,
      activePath !== null
    );
    return {
      nodes: flowNodes,
      edges: flowEdges,
      computedPositions: input.frozenPositions,
    };
  }

  // Construct ELK hierarchical graph: VPC -> Subnet -> Node
  const vpcMap = new Map<string, ElkNode>();
  const subnetMap = new Map<string, ElkNode>();
  const topChildren: ElkNode[] = [];

  for (const cont of input.containers) {
    if (cont.kind === "vpc") {
      const vpcElk: ElkNode = {
        id: cont.id,
        layoutOptions: {
          "elk.padding": "[top=44,left=22,bottom=22,right=22]",
          "elk.algorithm": "layered",
          "elk.direction": input.direction === "LR" ? "RIGHT" : "DOWN",
          "elk.spacing.nodeNode": "34",
        },
        children: [],
      };
      vpcMap.set(cont.address, vpcElk);
      topChildren.push(vpcElk);
    }
  }

  for (const cont of input.containers) {
    if (cont.kind === "subnet") {
      const subElk: ElkNode = {
        id: cont.id,
        layoutOptions: {
          "elk.padding": "[top=36,left=18,bottom=18,right=18]",
          "elk.algorithm": "layered",
          "elk.direction": input.direction === "LR" ? "RIGHT" : "DOWN",
          "elk.spacing.nodeNode": "28",
        },
        children: [],
      };
      subnetMap.set(cont.address, subElk);
      const vpcAddr = cont.parent_id?.startsWith("vpc:") ? cont.parent_id.slice(4) : null;
      if (vpcAddr && vpcMap.has(vpcAddr)) {
        vpcMap.get(vpcAddr)!.children!.push(subElk);
      } else {
        topChildren.push(subElk);
      }
    }
  }

  for (const node of input.nodes) {
    const measured = input.measuredSizes[node.id];
    const elkChild: ElkNode = {
      id: node.id,
      width: measured?.width ?? DEFAULT_NODE_WIDTH,
      height: measured?.height ?? DEFAULT_NODE_HEIGHT,
    };

    if (node.subnet_id && subnetMap.has(node.subnet_id)) {
      subnetMap.get(node.subnet_id)!.children!.push(elkChild);
    } else if (node.vpc_id && vpcMap.has(node.vpc_id)) {
      vpcMap.get(node.vpc_id)!.children!.push(elkChild);
    } else {
      topChildren.push(elkChild);
    }
  }

  // Filter out empty subnets/VPCs to keep canvas clean
  const nonEmptyTopChildren = topChildren.filter((child) => {
    if (child.id.startsWith("vpc:")) {
      const hasChildren = (child.children ?? []).some(
        (sub) => !sub.id.startsWith("subnet:") || (sub.children?.length ?? 0) > 0
      );
      if (hasChildren && child.children) {
        child.children = child.children.filter(
          (sub) => !sub.id.startsWith("subnet:") || (sub.children?.length ?? 0) > 0
        );
      }
      return hasChildren;
    }
    if (child.id.startsWith("subnet:")) {
      return (child.children?.length ?? 0) > 0;
    }
    return true;
  });

  const activeNodeIds = new Set(input.nodes.map((n) => n.id));
  const elkEdges = visibleEdges
    .filter((e) => activeNodeIds.has(e.source_id) && activeNodeIds.has(e.target_id))
    .map((e) => ({
      id: e.id,
      sources: [e.source_id],
      targets: [e.target_id],
    }));

  const rootGraph: ElkNode = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": input.direction === "LR" ? "RIGHT" : "DOWN",
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.spacing.nodeNode": "42",
      "elk.layered.spacing.nodeNodeBetweenLayers": "64",
      "elk.edgeRouting": "ORTHOGONAL",
    },
    children: nonEmptyTopChildren,
    edges: elkEdges,
  };

  const laidOut = await elk.layout(rootGraph);
  const positions: Record<string, NodePosition> = {};
  const containerDims: Record<string, { x: number; y: number; width: number; height: number }> = {};

  function collectPositions(elkNode: ElkNode): void {
    if (elkNode.id !== "root") {
      const x = elkNode.x ?? 0;
      const y = elkNode.y ?? 0;
      positions[elkNode.id] = { x, y };
      if (elkNode.id.startsWith("vpc:") || elkNode.id.startsWith("subnet:")) {
        containerDims[elkNode.id] = {
          x,
          y,
          width: elkNode.width ?? 320,
          height: elkNode.height ?? 200,
        };
      }
    }
    for (const ch of elkNode.children ?? []) {
      collectPositions(ch);
    }
  }
  collectPositions(laidOut);

  const flowNodes = buildFlowNodesFromPositions(
    input,
    positions,
    highlightedNodeIds,
    activePath !== null,
    containerDims
  );

  return {
    nodes: flowNodes,
    edges: flowEdges,
    computedPositions: positions,
  };
}

function buildFlowNodesFromPositions(
  input: LayoutInput,
  positions: Record<string, NodePosition>,
  highlightedNodeIds: Set<string>,
  hasPathSelection: boolean,
  containerDims?: Record<string, { x: number; y: number; width: number; height: number }>
): Node[] {
  const flowNodes: Node[] = [];
  const usedSubnets = new Set(input.nodes.map((n) => n.subnet_id).filter(Boolean));
  const usedVpcs = new Set(input.nodes.map((n) => n.vpc_id).filter(Boolean));

  for (const cont of input.containers) {
    if (cont.kind === "vpc" && usedVpcs.has(cont.address)) {
      const pos = positions[cont.id] ?? { x: 0, y: 0 };
      const dim = containerDims?.[cont.id];
      flowNodes.push({
        id: cont.id,
        type: "vpcFrame",
        position: pos,
        style: dim ? { width: dim.width, height: dim.height } : { width: 520, height: 320 },
        draggable: false,
        selectable: false,
        data: { container: cont },
        zIndex: -2,
      });
    }
  }

  for (const cont of input.containers) {
    if (cont.kind === "subnet" && usedSubnets.has(cont.address)) {
      const pos = positions[cont.id] ?? { x: 20, y: 40 };
      const dim = containerDims?.[cont.id];
      const hasVpcParent = cont.parent_id && usedVpcs.has(cont.parent_id.slice(4));
      flowNodes.push({
        id: cont.id,
        type: "subnetFrame",
        position: pos,
        parentId: hasVpcParent ? cont.parent_id! : undefined,
        extent: hasVpcParent ? "parent" : undefined,
        style: dim ? { width: dim.width, height: dim.height } : { width: 280, height: 180 },
        draggable: false,
        selectable: false,
        data: { container: cont },
        zIndex: -1,
      });
    }
  }

  for (const n of input.nodes) {
    const pos = positions[n.id] ?? { x: 0, y: 0 };
    const parentId = n.subnet_id
      ? `subnet:${n.subnet_id}`
      : n.vpc_id
        ? `vpc:${n.vpc_id}`
        : undefined;
    const isDimmed = hasPathSelection && !highlightedNodeIds.has(n.id);

    flowNodes.push({
      id: n.id,
      type: "blastNode",
      position: pos,
      parentId,
      extent: parentId ? "parent" : undefined,
      data: {
        node: n,
        isDimmed,
        isHighlighted: hasPathSelection && highlightedNodeIds.has(n.id),
      },
      zIndex: 2,
    });
  }

  return flowNodes;
}
