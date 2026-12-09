import { useEffect, useMemo, useState } from "react";
import { Command, CornerDownLeft, GitBranch, Search, ShieldAlert, ShieldCheck, Sliders, SunMoon, X } from "lucide-react";
import { useBlastGraphStore } from "../../app/store";

interface PaletteItem {
  id: string;
  category: "Action" | "View" | "Attack Path" | "Node" | "Finding";
  title: string;
  subtitle: string;
  run: () => void;
}

export function CommandPaletteModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const bundle = useBlastGraphStore((s) => s.bundle);
  const rawPlanBytes = useBlastGraphStore((s) => s.rawPlanBytes);
  const setActiveView = useBlastGraphStore((s) => s.setActiveView);
  const selectPath = useBlastGraphStore((s) => s.selectPath);
  const selectNode = useBlastGraphStore((s) => s.selectNode);
  const selectFinding = useBlastGraphStore((s) => s.selectFinding);
  const toggleTheme = useBlastGraphStore((s) => s.toggleTheme);
  const resetRemediationControls = useBlastGraphStore((s) => s.resetRemediationControls);
  const setViewMode = useBlastGraphStore((s) => s.setViewMode);

  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setCursor(0);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [
      {
        id: "act-theme",
        category: "Action",
        title: "Toggle Theme (Obsidian Dark / Daylight Light)",
        subtitle: "Switch visual contrast theme",
        run: () => toggleTheme(),
      },
      {
        id: "view-graph",
        category: "View",
        title: "Attack Graph Canvas",
        subtitle: "Interactive spatial topology & hop scrubber",
        run: () => setActiveView("workbench"),
      },
      {
        id: "view-rem",
        category: "View",
        title: "Remediation Diff Simulator",
        subtitle: "Branch-and-bound cut-set solver & edge diff",
        run: () => setActiveView("remediation"),
      },
      {
        id: "view-find",
        category: "View",
        title: "Findings Governance Table",
        subtitle: "All security findings & provenance pointers",
        run: () => setActiveView("findings"),
      },
      {
        id: "view-det",
        category: "View",
        title: "Detection Coverage Matrix",
        subtitle: "Telemetry & rule applicability",
        run: () => setActiveView("detection"),
      },
      {
        id: "view-man",
        category: "View",
        title: "Manifest & Telemetry",
        subtitle: "RFC 8785 SHA-256 digests & engine timings",
        run: () => setActiveView("manifest"),
      },
    ];

    if (bundle) {
      if (bundle.report.remediation.candidates.length > 0) {
        list.unshift({
          id: "act-sim-opt",
          category: "Action",
          title: `Simulate Optimal Fix (Cost ${bundle.report.remediation.total_cost})`,
          subtitle: "Preview minimum-cost path breaking remediation",
          run: () => {
            if (rawPlanBytes) void resetRemediationControls();
            setViewMode("simulated");
            setActiveView("remediation");
          },
        });
      }

      for (const p of bundle.report.graph.paths) {
        list.push({
          id: `path-${p.path_id}`,
          category: "Attack Path",
          title: `${p.path_id} (${p.classification})`,
          subtitle: p.summary,
          run: () => {
            selectPath(p.path_id);
            setActiveView("workbench");
          },
        });
      }

      for (const n of bundle.report.graph.nodes) {
        list.push({
          id: `node-${n.id}`,
          category: "Node",
          title: n.resource_address || n.label,
          subtitle: `${n.resource_type}${n.is_critical ? " · CRITICAL" : ""}`,
          run: () => {
            selectNode(n.id);
            setActiveView("workbench");
          },
        });
      }

      for (const f of bundle.report.findings) {
        list.push({
          id: `find-${f.finding_id}`,
          category: "Finding",
          title: `${f.rule_id} · ${f.title}`,
          subtitle: `${f.severity} · ${f.provenance.resource_address}`,
          run: () => {
            selectFinding(f);
            setActiveView("workbench");
          },
        });
      }
    }

    const q = query.trim().toLowerCase();
    return q
      ? list.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.subtitle.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q),
        )
      : list.slice(0, 14);
  }, [
    bundle,
    rawPlanBytes,
    query,
    toggleTheme,
    setActiveView,
    selectPath,
    selectNode,
    selectFinding,
    resetRemediationControls,
    setViewMode,
  ]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(ev: KeyboardEvent) {
      if (ev.key === "Escape") {
        ev.preventDefault();
        onClose();
      } else if (ev.key === "ArrowDown") {
        ev.preventDefault();
        setCursor((c) => (items.length ? (c + 1) % items.length : 0));
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        setCursor((c) => (items.length ? (c - 1 + items.length) % items.length : 0));
      } else if (ev.key === "Enter" && items[cursor]) {
        ev.preventDefault();
        items[cursor].run();
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, items, cursor, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/70 px-4 pt-16 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette search"
        className="obsidian-panel w-full max-w-xl overflow-hidden rounded-xl border shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
          <Search className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          <input
            type="text"
            autoFocus
            aria-label="Search nodes, attack paths, findings, or commands"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            placeholder="Jump to node, attack path, finding, view, or command..."
            className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-slate-100"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <ul className="max-h-80 divide-y divide-slate-200/70 overflow-y-auto dark:divide-slate-800/70">
          {items.length === 0 ? (
            <li className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching commands, resources, or paths.
            </li>
          ) : (
            items.map((item, idx) => (
              <li key={item.id}>
                <button
                  type="button"
                  onMouseEnter={() => setCursor(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-xs ${
                    idx === cursor
                      ? "bg-cyan-700 text-white"
                      : "hover:bg-slate-100 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {item.category === "Attack Path" ? (
                      <GitBranch className="h-3.5 w-3.5 shrink-0" />
                    ) : item.category === "Finding" ? (
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    ) : item.category === "Action" ? (
                      item.id === "act-theme" ? (
                        <SunMoon className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                      )
                    ) : item.category === "View" ? (
                      <Sliders className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Command className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-medium">{item.title}</div>
                      <div
                        className={`truncate font-mono text-[10px] ${
                          idx === cursor ? "text-cyan-100" : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 font-mono text-[10px]">
                    <span
                      className={`rounded px-1.5 py-0.5 ${
                        idx === cursor
                          ? "bg-white/20 text-white"
                          : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {item.category}
                    </span>
                    {idx === cursor && <CornerDownLeft className="h-3 w-3" />}
                  </div>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
