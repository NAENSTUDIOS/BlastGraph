import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useBlastGraphStore } from "../../app/store";

export function FindingsTableView() {
  const bundle = useBlastGraphStore((s) => s.bundle);
  const selectedFinding = useBlastGraphStore((s) => s.selectedFinding);
  const selectFinding = useBlastGraphStore((s) => s.selectFinding);
  const [query, setQuery] = useState("");
  const [sevFilter, setSevFilter] = useState<string>("ALL");
  const [clsFilter, setClsFilter] = useState<string>("ALL");

  const rows = useMemo(() => {
    if (!bundle) return [];
    const q = query.trim().toLowerCase();
    return bundle.report.findings.filter((f) => {
      if (sevFilter !== "ALL" && f.severity !== sevFilter) return false;
      if (clsFilter !== "ALL" && f.classification !== clsFilter) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.rule_id.toLowerCase().includes(q) ||
        f.finding_id.toLowerCase().includes(q) ||
        f.provenance.resource_address.toLowerCase().includes(q) ||
        f.provenance.json_pointer.toLowerCase().includes(q)
      );
    });
  }, [bundle, query, sevFilter, clsFilter]);

  if (!bundle) return null;

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold">Findings Governance Table</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Severity, Confidence, and Classification remain separated; select any finding to open its evidence trace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              aria-label="Search findings"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter rule, resource, pointer..."
              className="rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <select
            aria-label="Filter by severity"
            value={sevFilter}
            onChange={(e) => setSevFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="ALL">All Severities</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
            <option value="INFO">INFO</option>
          </select>
          <select
            aria-label="Filter by classification"
            value={clsFilter}
            onChange={(e) => setClsFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="ALL">All Classifications</option>
            <option value="CONFIRMED_IN_MODEL">CONFIRMED_IN_MODEL</option>
            <option value="POTENTIAL">POTENTIAL</option>
            <option value="INDETERMINATE">INDETERMINATE</option>
          </select>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[760px] border-collapse text-left text-xs">
          <thead className="sticky top-0 border-b border-slate-200 bg-slate-100 text-[11px] text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-950">
            <tr>
              <th className="px-3 py-2.5">Rule / ID</th>
              <th className="px-3 py-2.5">Severity</th>
              <th className="px-3 py-2.5">Confidence</th>
              <th className="px-3 py-2.5">Classification</th>
              <th className="px-3 py-2.5">Primary Resource &amp; Finding</th>
              <th className="px-3 py-2.5">JSON Pointer</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No findings match the current filter.
                </td>
              </tr>
            ) : (
              rows.map((f) => {
                const isSelected = selectedFinding?.finding_id === f.finding_id;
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
                      <div className="font-bold text-cyan-500">{f.rule_id}</div>
                      <div className="text-[10px] text-slate-400">{f.finding_id}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono font-bold">{f.severity}</td>
                    <td className="px-3 py-2.5 font-mono text-indigo-400">{f.confidence}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px]">{f.classification}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{f.title}</div>
                      <div className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {f.provenance.resource_address}
                      </div>
                    </td>
                    <td className="max-w-[240px] truncate px-3 py-2.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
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
