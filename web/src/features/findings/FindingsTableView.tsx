import { useMemo, useState } from "react";
import { Info, RotateCcw, Search } from "lucide-react";
import { useBlastGraphStore } from "../../app/store";
import type { FindingData, Severity } from "../../shared/types/reportSchema";

function getFindingPathContext(f: FindingData): string | null {
  const pid = typeof f.evidence?.path_id === "string" ? f.evidence.path_id : null;
  const nodes = Array.isArray(f.evidence?.node_ids)
    ? (f.evidence.node_ids as unknown[]).filter((x): x is string => typeof x === "string")
    : [];
  const cleanChain = nodes.map((n) => n.replace(/^asset:/, "")).join(" → ");
  if (pid && cleanChain) {
    return `${pid} (${Math.max(0, nodes.length - 1)} hop${nodes.length - 1 === 1 ? "" : "s"}): ${cleanChain}`;
  }
  return pid;
}

type SortKey = "severity_desc" | "classification" | "resource_asc" | "rule_asc";

const SEVERITY_ORDER: Record<Severity, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
  INFO: 4,
};

const ALL_SEVERITIES: Severity[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"];

export function FindingsTableView() {
  const bundle = useBlastGraphStore((s) => s.bundle);
  const selectedFinding = useBlastGraphStore((s) => s.selectedFinding);
  const selectFinding = useBlastGraphStore((s) => s.selectFinding);
  const [query, setQuery] = useState("");
  const [sevFilter, setSevFilter] = useState<string>("ALL");
  const [clsFilter, setClsFilter] = useState<string>("ALL");
  const [resourceFilter, setResourceFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<SortKey>("severity_desc");

  const uniqueResources = useMemo(() => {
    if (!bundle) return [];
    const set = new Set<string>();
    for (const f of bundle.report.findings) {
      if (f.provenance.resource_address) set.add(f.provenance.resource_address);
    }
    return [...set].sort();
  }, [bundle]);

  const sevCounts = useMemo(() => {
    const counts: Record<Severity, number> = {
      CRITICAL: 0,
      HIGH: 0,
      MEDIUM: 0,
      LOW: 0,
      INFO: 0,
    };
    if (!bundle) return counts;
    for (const f of bundle.report.findings) {
      counts[f.severity] = (counts[f.severity] ?? 0) + 1;
    }
    return counts;
  }, [bundle]);

  const rows = useMemo(() => {
    if (!bundle) return [];
    const q = query.trim().toLowerCase();
    const filtered = bundle.report.findings.filter((f) => {
      if (sevFilter !== "ALL" && f.severity !== sevFilter) return false;
      if (clsFilter !== "ALL" && f.classification !== clsFilter) return false;
      if (resourceFilter !== "ALL" && f.provenance.resource_address !== resourceFilter) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.rule_id.toLowerCase().includes(q) ||
        f.finding_id.toLowerCase().includes(q) ||
        f.provenance.resource_address.toLowerCase().includes(q) ||
        f.provenance.json_pointer.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "severity_desc") {
        const diff = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
        return diff !== 0 ? diff : a.rule_id.localeCompare(b.rule_id);
      }
      if (sortBy === "classification") {
        const diff = a.classification.localeCompare(b.classification);
        return diff !== 0 ? diff : SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
      }
      if (sortBy === "resource_asc") {
        return a.provenance.resource_address.localeCompare(b.provenance.resource_address);
      }
      return a.rule_id.localeCompare(b.rule_id);
    });
  }, [bundle, query, sevFilter, clsFilter, resourceFilter, sortBy]);

  if (!bundle) return null;

  function resetFilters() {
    setQuery("");
    setSevFilter("ALL");
    setClsFilter("ALL");
    setResourceFilter("ALL");
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Findings Governance Table
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Select any finding to jump to its Evidence Inspector trace, provenance pointer, and
            remediation context.
          </p>
        </div>

        <div className="text-xs font-mono text-slate-600 dark:text-slate-400">
          Showing {rows.length} of {bundle.report.findings.length}
        </div>
      </div>

      {/* Explicit Severity vs Confidence vs Classification Explainer */}
      <div className="flex items-start gap-2 rounded-md border border-cyan-600/30 bg-cyan-50/70 px-3 py-2 text-xs text-slate-800 dark:border-cyan-500/30 dark:bg-slate-900 dark:text-slate-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-400" />
        <p>
          <strong>Severity vs. Confidence vs. Classification:</strong>{" "}
          <strong>Severity</strong> scores potential impact if exploited;{" "}
          <strong>Confidence</strong> measures how complete static Terraform evidence is (never an
          exploit probability); <strong>Classification</strong> separates{" "}
          <code className="font-mono">CONFIRMED_IN_MODEL</code> from unresolved{" "}
          <code className="font-mono">INDETERMINATE</code> paths.
        </p>
      </div>

      {/* Interactive Severity Grouping Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by severity group">
        <button
          type="button"
          onClick={() => setSevFilter("ALL")}
          className={`min-h-[28px] rounded border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
            sevFilter === "ALL"
              ? "border-cyan-600 bg-cyan-500/15 text-cyan-800 dark:text-cyan-300"
              : "border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          }`}
        >
          ALL ({bundle.report.findings.length})
        </button>
        {ALL_SEVERITIES.map((sev) => (
          <button
            key={sev}
            type="button"
            onClick={() => setSevFilter(sevFilter === sev ? "ALL" : sev)}
            className={`min-h-[28px] rounded border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
              sevFilter === sev
                ? "border-cyan-600 bg-cyan-500/15 text-cyan-800 dark:text-cyan-300"
                : "border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            {sev} ({sevCounts[sev]})
          </button>
        ))}
      </div>

      {/* Search, Resource, Classification & Sort Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            aria-label="Search findings"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter rule, title, resource, pointer..."
            className="min-h-[34px] w-full rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <select
          aria-label="Filter by severity"
          value={sevFilter}
          onChange={(e) => setSevFilter(e.target.value)}
          className="min-h-[34px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="ALL">All Severities</option>
          {ALL_SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by classification"
          value={clsFilter}
          onChange={(e) => setClsFilter(e.target.value)}
          className="min-h-[34px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="ALL">All Classifications</option>
          <option value="CONFIRMED_IN_MODEL">CONFIRMED_IN_MODEL</option>
          <option value="POTENTIAL">POTENTIAL</option>
          <option value="INDETERMINATE">INDETERMINATE</option>
        </select>

        <select
          aria-label="Filter by resource"
          value={resourceFilter}
          onChange={(e) => setResourceFilter(e.target.value)}
          className="min-h-[34px] max-w-[220px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="ALL">All Resources ({uniqueResources.length})</option>
          {uniqueResources.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>

        <select
          aria-label="Sort findings"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          className="min-h-[34px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="severity_desc">Sort: Severity (Critical first)</option>
          <option value="classification">Sort: Classification</option>
          <option value="resource_asc">Sort: Resource Address</option>
          <option value="rule_asc">Sort: Rule ID</option>
        </select>
      </div>

      {/* Mobile Card List (<768px) to avoid forced horizontal scroll */}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto md:hidden">
        {rows.length === 0 ? (
          <div className="rounded-lg border border-slate-300 bg-white p-6 text-center text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <p>No findings match the current filters.</p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-2 inline-flex min-h-[32px] items-center gap-1 rounded border border-cyan-600/40 px-3 py-1 font-semibold text-cyan-700 dark:text-cyan-400"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Filters
            </button>
          </div>
        ) : (
          rows.map((f) => {
            const pathCtx = getFindingPathContext(f);
            return (
              <button
                key={f.finding_id}
                type="button"
                onClick={() => selectFinding(f)}
                className="w-full rounded-lg border border-slate-300 bg-white p-3 text-left text-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[11px]">
                  <span className="font-bold text-cyan-700 dark:text-cyan-300">{f.rule_id}</span>
                  <span className="font-bold">{f.severity}</span>
                </div>
                <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">{f.title}</div>
                {pathCtx && (
                  <div className="mt-0.5 font-mono text-[11px] text-cyan-800 dark:text-cyan-300">
                    {pathCtx}
                  </div>
                )}
                <div className="mt-1 flex flex-wrap gap-2 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                  <span>CONF: {f.confidence}</span>
                  <span>{f.classification}</span>
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-slate-600 dark:text-slate-400">
                  {f.provenance.resource_address} ({f.provenance.json_pointer})
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Desktop Data Table (>=768px) */}
      <div className="hidden min-h-0 flex-1 overflow-auto rounded-lg border border-slate-300 bg-white md:block dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 border-b border-slate-200 bg-slate-100 text-[11px] text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
            <tr>
              <th scope="col" className="px-3 py-2.5">Rule / ID</th>
              <th scope="col" className="px-3 py-2.5">Severity</th>
              <th scope="col" className="px-3 py-2.5">Confidence</th>
              <th scope="col" className="px-3 py-2.5">Classification</th>
              <th scope="col" className="px-3 py-2.5">Primary Resource &amp; Finding</th>
              <th scope="col" className="px-3 py-2.5">JSON Pointer</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-600 dark:text-slate-300">
                  <p>No findings match the current filters.</p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-2 inline-flex min-h-[32px] items-center gap-1 rounded border border-cyan-600/40 px-3 py-1 font-semibold text-cyan-700 hover:bg-cyan-500/10 dark:text-cyan-400"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset Filters
                  </button>
                </td>
              </tr>
            ) : (
              rows.map((f) => {
                const isSelected = selectedFinding?.finding_id === f.finding_id;
                const pathCtx = getFindingPathContext(f);
                return (
                  <tr
                    key={f.finding_id}
                    tabIndex={0}
                    onClick={() => selectFinding(f)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        selectFinding(f);
                      }
                    }}
                    className={`cursor-pointer transition ${
                      isSelected
                        ? "bg-cyan-500/10"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <td className="px-3 py-2.5 font-mono text-[11px]">
                      <div className="font-bold text-cyan-700 dark:text-cyan-300">{f.rule_id}</div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">
                        {f.finding_id}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono font-bold text-slate-900 dark:text-slate-100">
                      {f.severity}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-indigo-700 dark:text-indigo-300">
                      {f.confidence}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                      {f.classification}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{f.title}</div>
                      {pathCtx && (
                        <div className="mt-0.5 font-mono text-[11px] text-cyan-800 dark:text-cyan-300">
                          {pathCtx}
                        </div>
                      )}
                      <div className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                        {f.provenance.resource_address}
                      </div>
                    </td>
                    <td className="max-w-[240px] truncate px-3 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      {f.provenance.json_pointer}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
