import { cn } from "@/utils/format";

/** Determinate progress bar; fills from the inline start so it mirrors in RTL. */
export function ProgressBar({ value, max = 100, label, showValue, className }: { value: number; max?: number; label: string; showValue?: boolean; className?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={className}>
      {showValue && (
        <div className="mb-1 flex justify-between text-xs text-ink-700 font-semibold">
          <span>{label}</span>
          <span>{Math.round(pct)}%</span>
        </div>
      )}
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(max, Math.max(0, value))} className="h-2.5 overflow-hidden rounded-full bg-white shadow-inner ring-1 ring-brand-100">
        <div className={cn("h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-500 transition-all duration-500")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}