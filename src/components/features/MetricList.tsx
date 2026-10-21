import { StatusBadge } from "@/components/ui/Badge";
import type { WeeklyAnalytics } from "@/types";
import { formatScore } from "@/utils/format";

/** Latest metrics with the deterministic trend label and a simple bar (width = average / 5). */
export function MetricList({ analytics }: { analytics: WeeklyAnalytics }) {
  if (analytics.metrics.length === 0) return null;
  return (
    <ul className="divide-y divide-brand-50">
      {analytics.metrics.map((m) => {
        const t = analytics.trends[m.metricKey];
        return (
          <li key={m.metricKey} className="py-3">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-ink-700" title={m.label}>{m.label}</span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="font-medium">{formatScore(m.average)}</span>
                {t && <StatusBadge status={t.direction} />}
              </span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-mist-100" aria-hidden>
              <div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${(m.average / 5) * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
