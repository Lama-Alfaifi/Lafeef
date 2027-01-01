import { StatusBadge } from "@/components/ui/Badge";
import type { WeeklyAnalytics } from "@/types";
import { formatScore } from "@/utils/format";
import { ScoreScale } from "@/components/features/VisualIndex";

/** Latest metrics with the deterministic trend label and a simple bar (width = average / 5). */
export function MetricList({ analytics }: { analytics: WeeklyAnalytics }) {
  if (analytics.metrics.length === 0) return null;
  return (
    <ul className="divide-y divide-line">
      {analytics.metrics.map((m) => {
        const t = analytics.trends[m.metricKey];
        return (
          <li key={m.metricKey} className="py-3">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 break-words font-medium text-ink-900" title={m.label}>{m.label}</span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="font-bold tabular-nums">{formatScore(m.average)}</span>
                {t && <StatusBadge status={t.direction} />}
              </span>
            </div>
            <ScoreScale value={m.average} label={`${m.label} ${formatScore(m.average)}`} className="mt-2.5" />
          </li>
        );
      })}
    </ul>
  );
}
