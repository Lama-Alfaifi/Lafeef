import { cn } from "@/utils/format";

/** Determinate progress; fills from the inline start so it mirrors in RTL. */
export function ProgressBar({ value, max = 100, label, showValue, className }: { value: number; max?: number; label: string; showValue?: boolean; className?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={className}>
      {showValue && (
        <div className="mb-1.5 flex justify-between gap-3 text-xs font-semibold text-muted">
          <span>{label}</span>
          <span className="tabular-nums">{Math.round(pct)}%</span>
        </div>
      )}
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(max, Math.max(0, value))} className="h-2 overflow-hidden rounded-full bg-faint ring-1 ring-line">
        <div className={cn("h-full rounded-full bg-pine-600 transition-all duration-slow ease-ledger")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
