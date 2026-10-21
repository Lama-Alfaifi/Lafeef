import type { MetricValue, TrendDirection } from "@/types";
import { classifyMetric } from "@/lib/analytics";
import { HIGH_SCORE_THRESHOLD, LOW_SCORE_THRESHOLD } from "@/utils/constants";

type Trends = Record<string, { change: number; direction: TrendDirection }>;
interface Finding { metricKeys: string[]; evidenceType?: "low_score" | "declining_trend" | "repeated_feedback" }

const th = { low: LOW_SCORE_THRESHOLD, high: HIGH_SCORE_THRESHOLD };

/** A strength needs at least one cited metric that is genuinely high and not declining. */
export function isStrengthSupported(f: Finding, metrics: MetricValue[], trends: Trends): boolean {
  return f.metricKeys.some((k) => {
    const m = metrics.find((x) => x.metricKey === k);
    return !!m && classifyMetric(m, trends[k], th).strength;
  });
}

/**
 * An area for improvement must be backed by the evidence type it claims:
 * a low score, a declining trend, or a repeated complaint (>=2 mentions, enforced by schema).
 */
export function isAreaSupported(
  f: Finding,
  metrics: MetricValue[],
  trends: Trends,
  hasThemes: boolean
): boolean {
  if (f.evidenceType === "repeated_feedback") return hasThemes;

  const evidence = f.evidenceType;

  return f.metricKeys.some((k) => {
    const m = metrics.find((x) => x.metricKey === k);
    if (!m) return false;

    const reasons = classifyMetric(m, trends[k], th).weaknessReasons;

    return evidence ? reasons.includes(evidence) : reasons.length > 0;
  });
}
