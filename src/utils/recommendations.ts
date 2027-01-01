import { measureImprovement } from "@/lib/analytics";
import { sanitizeAnalytics } from "@/lib/privacy/policy";
import { addWeeksToWeekId, getIsoWeekId } from "@/utils/dates";
import type { Recommendation, RecommendationStatus, TrendDirection, WeeklyAnalytics } from "@/types";
import type { AiLanguage } from "@/lib/ai/language";

export type RecommendationFilter = "open" | RecommendationStatus | "all";

export const RECOMMENDATION_STATUSES: { value: RecommendationStatus; label: string }[] = [
  { value: "not_started", label: "Not Started" },
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
  { value: "dismissed", label: "Dismissed" },
];

export const isOpen = (r: Pick<Recommendation, "status">) => r.status === "not_started" || r.status === "in_progress";

export interface RecommendationCounts { open: number; not_started: number; in_progress: number; completed: number; dismissed: number; all: number }

export function recommendationCounts(recs: readonly Pick<Recommendation, "status">[]): RecommendationCounts {
  const c: RecommendationCounts = { open: 0, not_started: 0, in_progress: 0, completed: 0, dismissed: 0, all: recs.length };
  for (const r of recs) {
    c[r.status]++;
    if (isOpen(r)) c.open++;
  }
  return c;
}

/** Newest first. "open" = not started or in progress. */
export function filterRecommendations(recs: readonly Recommendation[], filter: RecommendationFilter): Recommendation[] {
  return recs
    .filter((r) => (filter === "all" ? true : filter === "open" ? isOpen(r) : r.status === filter))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export type Improvement =
  | { kind: "not_applicable" }
  | { kind: "waiting"; valueAtCompletion: number; baseline: number; measurementWeekId?: string; deadlineWeekId?: string }
  | { kind: "expired"; baseline: number; deadlineWeekId: string }
  | { kind: "measured"; baseline: number; current: number; change: number; direction: TrendDirection; label: string; weekId: string };

/** Frozen measurement window; legacy rows derive it from their creation week. */
export function measurementWindow(rec: Recommendation): {
  baselineWeekId?: string; measurementWeekId: string; deadlineWeekId: string;
} {
  if (rec.measurementWeekId && rec.measurementDeadlineWeekId) {
    return {
      baselineWeekId: rec.baselineWeekId,
      measurementWeekId: rec.measurementWeekId,
      deadlineWeekId: rec.measurementDeadlineWeekId,
    };
  }
  const createdWeek = getIsoWeekId(new Date(rec.createdAt));
  return {
    baselineWeekId: rec.baselineWeekId ?? createdWeek,
    measurementWeekId: addWeeksToWeekId(createdWeek, 2),
    deadlineWeekId: addWeeksToWeekId(createdWeek, 4),
  };
}

/**
 * Before/after comparison inside the frozen measurement window only.
 * Baseline is the value frozen at creation; the outcome is the first
 * privacy-visible week at/after the measurement week, no later than the
 * deadline, and after completion. Later weeks never move the result.
 * Wording is correlational, never causal.
 */
export function improvementFor(rec: Recommendation, analytics: readonly WeeklyAnalytics[]): Improvement {
  const baseline = rec.baselineValue ?? rec.valueAtCompletion;
  if (rec.status !== "completed" || baseline === undefined || baseline === null || !rec.metricKey || !rec.completedWeekId) {
    return { kind: "not_applicable" };
  }
  const window = measurementWindow(rec);
  if (rec.measuredValue !== undefined && rec.measuredWeekId) {
    const r = measureImprovement(baseline, rec.measuredValue);
    return { kind: "measured", baseline, current: rec.measuredValue, change: r.change, direction: r.direction, label: r.label, weekId: rec.measuredWeekId };
  }
  const metricKey = rec.metricKey;
  const candidate = [...analytics]
    .sort((a, b) => a.weekId.localeCompare(b.weekId))
    .map((a) => sanitizeAnalytics(a))
    .find((a) => !a.belowThreshold
      && a.weekId >= window.measurementWeekId
      && a.weekId <= window.deadlineWeekId
      && a.weekId > rec.completedWeekId!
      && a.metrics.some((m) => m.metricKey === metricKey));
  const current = candidate?.metrics.find((m) => m.metricKey === metricKey);
  if (candidate && current) {
    const r = measureImprovement(baseline, current.average);
    return { kind: "measured", baseline, current: current.average, change: r.change, direction: r.direction, label: r.label, weekId: candidate.weekId };
  }
  const latestWeek = [...analytics].map((a) => a.weekId).sort().at(-1);
  if (rec.measurementStatus === "expired"
    || rec.completedWeekId > window.deadlineWeekId
    || (latestWeek !== undefined && latestWeek > window.deadlineWeekId)) {
    return { kind: "expired", baseline, deadlineWeekId: window.deadlineWeekId };
  }
  return {
    kind: "waiting",
    valueAtCompletion: rec.valueAtCompletion ?? baseline,
    baseline,
    measurementWeekId: window.measurementWeekId,
    deadlineWeekId: window.deadlineWeekId,
  };
}

export interface ImprovementSummary { measured: number; increased: number; stable: number; decreased: number; waiting: number }

/** How many completed recommendations have a later measurement, and which way the metric moved. */
export function improvementSummary(recs: readonly Recommendation[], analytics: readonly WeeklyAnalytics[]): ImprovementSummary {
  const s: ImprovementSummary = { measured: 0, increased: 0, stable: 0, decreased: 0, waiting: 0 };
  for (const r of recs) {
    const i = improvementFor(r, analytics);
    if (i.kind === "waiting") s.waiting++;
    if (i.kind !== "measured") continue;
    s.measured++;
    if (i.direction === "improving") s.increased++;
    else if (i.direction === "declining") s.decreased++;
    else s.stable++;
  }
  return s;
}

/**
 * Text of the notification sent when a completed recommendation has a later measurement.
 * Correlational wording only: it states what changed after completion and never says why.
 */
/** Display label for a measured change; correlational wording only, in either language. */
export function improvementLabel(direction: TrendDirection, lang: AiLanguage = "en"): string {
  if (lang === "ar") {
    return direction === "improving"
      ? "ارتفعت الدرجة بعد تنفيذ التوصية"
      : direction === "declining"
        ? "انخفضت الدرجة بعد تنفيذ التوصية"
        : "بقيت الدرجة مستقرة بعد تنفيذ التوصية";
  }
  return direction === "improving"
    ? "Score increased after the recommendation was implemented"
    : direction === "declining"
      ? "Score decreased after the recommendation was implemented"
      : "Score remained stable after the recommendation was implemented";
}

/**
 * Text of the notification sent when a completed recommendation has a later measurement.
 * Correlational wording only: it states what changed after completion and never says why.
 */
export function improvementMessage(metricLabel: string, baseline: number, current: number, lang: AiLanguage = "en"): { title: string; body: string } {
  const r = measureImprovement(baseline, current);
  const sign = r.change > 0 ? "+" : "";
  const label = improvementLabel(r.direction, lang);
  const from = baseline.toFixed(1);
  const to = current.toFixed(1);
  const delta = `${sign}${r.change.toFixed(1)}`;
  if (lang === "ar") {
    return {
      title: "نتيجة توصية متاحة",
      body: `${label}: ${metricLabel} انتقل من ${from} إلى ${to} (${delta}). قد تكون عوامل أخرى ساهمت أيضاً.`,
    };
  }
  return {
    title: "A recommendation result is available",
    body: `${label}: ${metricLabel} went from ${from} to ${to} (${delta}). Other factors may also have contributed.`,
  };
}