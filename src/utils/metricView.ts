import type { Club, MetricValue, TrendDirection, WeeklyAnalytics } from "@/types";
import { RATING_MAX, RATING_MIN } from "@/utils/constants";
import { sanitizeAnalytics } from "@/lib/privacy/policy";

const round = (n: number, digits = 2) => Math.round(n * 10 ** digits) / 10 ** digits;

export interface MetricCardData {
  metricKey: string;
  label: string;
  current: number;
  /** current − change (null when this metric had no previous week to compare with). */
  previous: number | null;
  change: number | null;
  direction: TrendDirection | null;
  /** Week the change compares against, and its distance; null without a trend. */
  previousWeekId: string | null;
  gapWeeks: number | null;
  responseCount: number;
}

/** View-model for one week's metrics. Change and direction come from the stored deterministic trends. */
export function metricCards(
  analytics: Pick<WeeklyAnalytics, "metrics" | "trends"> & Partial<WeeklyAnalytics>,
  threshold?: number,
): MetricCardData[] {
  const safe = sanitizeAnalytics({ ...analytics, metrics: analytics.metrics, trends: analytics.trends } as WeeklyAnalytics, threshold);
  return safe.metrics.map((m) => {
    const trend = safe.trends[m.metricKey];
    return {
      metricKey: m.metricKey,
      label: m.label,
      current: m.average,
      previous: trend ? round(m.average - trend.change) : null,
      change: trend ? trend.change : null,
      direction: trend ? trend.direction : null,
      previousWeekId: trend ? trend.previousWeekId : null,
      gapWeeks: trend ? trend.gapWeeks : null,
      responseCount: m.responseCount,
    };
  });
}

/** Highest and lowest average. `weakest` is null when there is only one metric (it would be the same one). */
export function extremes(cards: readonly MetricCardData[]): { strongest: MetricCardData | null; weakest: MetricCardData | null } {
  if (cards.length === 0) return { strongest: null, weakest: null };
  const sorted = [...cards].sort((a, b) => b.current - a.current || a.label.localeCompare(b.label));
  return { strongest: sorted[0]!, weakest: sorted.length > 1 ? sorted[sorted.length - 1]! : null };
}

export interface DistributionRow { rating: number; count: number; percent: number }

/** Counts and share of each rating (1–5) for one metric. */
export function ratingDistribution(metric: Pick<MetricValue, "distribution">): DistributionRow[] {
  const counts: number[] = [];
  for (let r = RATING_MIN; r <= RATING_MAX; r++) counts.push(metric.distribution[String(r)] ?? 0);
  const total = counts.reduce((s, c) => s + c, 0);
  return counts.map((count, i) => ({ rating: RATING_MIN + i, count, percent: total ? round((count / total) * 100, 1) : 0 }));
}

export interface WeekPoint { week: string; participation: number; satisfaction: number | null }

/** Oldest → newest. Satisfaction stays hidden (null) for weeks below the privacy minimum. */
export function weeklySeries(all: readonly WeeklyAnalytics[], threshold?: number): WeekPoint[] {
  return [...all]
    .sort((a, b) => a.weekId.localeCompare(b.weekId))
    .map((raw) => {
      const a = sanitizeAnalytics(raw, threshold);
      return { week: a.weekId, participation: Math.round(a.responseRate * 100), satisfaction: a.belowThreshold ? null : a.overallSatisfaction };
    });
}

export interface ClubScore { id: string; name: string; satisfaction: number; participation: number; weekId: string }

/** Clubs with a visible latest satisfaction score, best first; optionally limited to one category. */
export function clubComparison(clubs: readonly Club[], latest: ReadonlyMap<string, WeeklyAnalytics>, categoryId = "", threshold?: number): ClubScore[] {
  const rows: ClubScore[] = [];
  for (const club of clubs) {
    if (categoryId && club.categoryId !== categoryId) continue;
    const raw = latest.get(club.id);
    const a = raw ? sanitizeAnalytics(raw, threshold) : null;
    if (!a || a.belowThreshold || a.overallSatisfaction === null) continue;
    rows.push({ id: club.id, name: club.name, satisfaction: a.overallSatisfaction, participation: Math.round(a.responseRate * 100), weekId: a.weekId });
  }
  return rows.sort((a, b) => b.satisfaction - a.satisfaction || a.name.localeCompare(b.name));
}