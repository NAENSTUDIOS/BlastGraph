import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  AlertTriangle,
  Database,
  Globe,
  HardDrive,
  HelpCircle,
  KeyRound,
  Lock,
  Server,
  ShieldAlert,
  UserCheck,
  Zap,
} from "lucide-react";
import type { GraphContainerData, GraphNodeData } from "../../shared/types/reportSchema";

function NodeIcon({ nodeType }: { nodeType: string }) {
  switch (nodeType) {
    case "internet":
      return <Globe className="h-4 w-4 text-rose-400" />;
    case "compute":
      return <Server className="h-4 w-4 text-sky-400" />;
    case "lambda":
      return <Zap className="h-4 w-4 text-amber-400" />;
    case "database":
      return <Database className="h-4 w-4 text-purple-400" />;
    case "storage":
      return <HardDrive className="h-4 w-4 text-cyan-400" />;
    case "secret":
    case "kms":
      return <KeyRound className="h-4 w-4 text-rose-400" />;
    case "identity":
      return <UserCheck className="h-4 w-4 text-indigo-400" />;
    default:
      return <ShieldAlert className="h-4 w-4 text-slate-400" />;
  }
}

export function BlastGraphNode({ data, selected }: NodeProps) {
  const payload = data as {
    node: GraphNodeData;
    isDimmed?: boolean;
    isHighlighted?: boolean;
  };
  const node = payload.node;

  const borderClass = selected
    ? "border-cyan-400 ring-2 ring-cyan-400/30"
    : node.unknown
      ? "border-slate-500 border-dotted"
      : node.is_critical
        ? "border-rose-500/70"
        : payload.isHighlighted
          ? "border-amber-400/80"
          : "border-slate-700/90 dark:border-slate-700 border-slate-300";

  return (
    <div
      className={`min-w-[216px] max-w-[250px] rounded-md border bg-white px-3 py-2 shadow-sm transition-opacity dark:bg-slate-900/95 ${borderClass} ${
        payload.isDimmed ? "opacity-25" : "opacity-100"
      }`}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !bg-slate-400" />
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <NodeIcon nodeType={node.node_type} />
          <span className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
            {node.resource_type}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {node.is_critical && (
            <span
              title="Critical Target Asset"
              className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-bold text-rose-500"
            >
              CRITICAL
            </span>
          )}
          {node.unknown && (
            <span title="Contains after_unknown attributes">
              <HelpCircle className="h-3.5 w-3.5 text-slate-400" />
            </span>
          )}
          {node.sensitive && (
            <span title="Contains redacted sensitive fields">
              <Lock className="h-3.5 w-3.5 text-amber-400" />
            </span>
          )}
        </div>
      </div>

      <div className="mt-1 truncate font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
        {node.label}
      </div>

      {node.is_entry && (
        <div className="mt-1 flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400">
          <AlertTriangle className="h-3 w-3" />
          <span>Entry / Trigger Node</span>
        </div>
      )}
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-cyan-400" />
    </div>
  );
}

export function VpcFrameNode({ data }: NodeProps) {
  const { container } = data as { container: GraphContainerData };
  return (
    <div className="h-full w-full rounded-lg border border-dashed border-slate-400/70 bg-slate-100/40 p-2.5 dark:border-slate-600/80 dark:bg-slate-900/35">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
          VPC: {container.label} {container.cidr ? `(${container.cidr})` : ""}
        </span>
        <span className="rounded border border-slate-400/50 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600 dark:border-slate-600 dark:text-slate-400">
          VISUAL FRAME ONLY — NOT REACHABILITY PROOF
        </span>
      </div>
    </div>
  );
}

export function SubnetFrameNode({ data }: NodeProps) {
  const { container } = data as { container: GraphContainerData };
  return (
    <div className="h-full w-full rounded-md border border-slate-300/80 bg-slate-200/40 p-2 dark:border-slate-700/80 dark:bg-slate-800/35">
      <div className="font-mono text-[10px] font-medium text-slate-600 dark:text-slate-400">
        Subnet: {container.label} {container.cidr ? `(${container.cidr})` : ""}
      </div>
    </div>
  );
}
