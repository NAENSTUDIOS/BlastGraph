import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useBlastGraphStore } from "../../app/store";

export function ToastHost() {
  const toasts = useBlastGraphStore((s) => s.toasts);
  const dismissToast = useBlastGraphStore((s) => s.dismissToast);

  const visible = toasts.slice(-2);
  if (visible.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Workspace notifications"
      className="obsidian-panel shrink-0 border-b px-3 py-1.5 sm:px-4"
    >
      <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
        {visible.map((t) => {
          const tone =
            t.tone === "success"
              ? "border-emerald-500/50 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/35 dark:text-emerald-200"
              : t.tone === "warning"
                ? "border-amber-500/50 bg-amber-50 text-amber-950 dark:bg-amber-950/35 dark:text-amber-200"
                : t.tone === "error"
                  ? "border-rose-500/50 bg-rose-50 text-rose-950 dark:bg-rose-950/35 dark:text-rose-200"
                  : "border-cyan-500/50 bg-cyan-50 text-slate-900 dark:bg-slate-900 dark:text-slate-100";

          const Icon =
            t.tone === "success"
              ? CheckCircle2
              : t.tone === "warning"
                ? AlertTriangle
                : t.tone === "error"
                  ? XCircle
                  : Info;

          return (
            <div
              key={t.id}
              role="status"
              className={`flex min-w-0 items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs ${tone}`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate font-medium">{t.message}</span>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
