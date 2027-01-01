import type {
  AssessmentQuestion,
  AssessmentResponse,
  ChoiceResult,
  DenominatorSource,
  MetricValue,
  TrendDirection,
  WeeklyAnalytics,
} from "@/types";
import { RATING_MAX, RATING_MIN, TREND_DELTA } from "@/utils/constants";
import { weekGap } from "@/utils/dates";
import { effectivePrivacyThreshold, isAggregateVisible, suppressChoiceOptions } from "@/lib/privacy/policy";

export { suppressChoiceOptions };

const round = (n: number, digits = 2) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

/** Classify a change in average score using the fixed TREND_DELTA rule. */
export function classifyTrend(change: number, delta = TREND_DELTA): TrendDirection {
  if (change >= delta) return "improving";
  if (change <= -delta) return "declining";
  return "stable";
}

/**
 * Participation = valid responses / eligible members frozen at assessment
 * open. Not clipped: members who joined after opening can respond, so a rate
 * above 1 is reported as-is rather than silently capped at 100%.
 */
export function responseRate(responses: number, eligibleMembers: number): number {
  if (eligibleMembers <= 0) return 0;
  return round(responses / eligibleMembers, 4);
}

/** Ratings are whole stars; fractional legacy values are invalid, not rounded. */
function isValidRating(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= RATING_MIN && v <= RATING_MAX;
}

/** Average + distribution for one rating question. Invalid answers are ignored. */
export function computeRatingMetric(
  question: AssessmentQuestion,
  responses: Pick<AssessmentResponse, "answers">[],
): MetricValue | null {
  const values = responses.map((r) => r.answers[question.id]).filter(isValidRating);
  if (values.length === 0) return null;

  const distribution: Record<string, number> = {};
  for (let s = RATING_MIN; s <= RATING_MAX; s++) distribution[String(s)] = 0;
  for (const v of values) distribution[String(v)]! += 1;

  return {
    metricKey: question.metricKey ?? question.id,
    label: question.text,
    average: round(values.reduce((a, b) => a + b, 0) / values.length),
    responseCount: values.length,
    distribution,
  };
}

/** Privacy-safe multiple-choice result, or null below the threshold. */
export function computeChoiceResult(
  question: AssessmentQuestion,
  responses: Pick<AssessmentResponse, "answers">[],
  minResponses: number,
): ChoiceResult | null {
  const counts = new Map<string, number>((question.options ?? []).map((o) => [o, 0]));
  let total = 0;
  for (const r of responses) {
    const a = r.answers[question.id];
    if (typeof a === "string" && counts.has(a)) {
      counts.set(a, counts.get(a)! + 1);
      total += 1;
    }
  }
  const options = suppressChoiceOptions(
    [...counts.entries()].map(([option, count]) => ({ option, count })),
    total,
    minResponses,
  );
  if (!options) return null;
  return {
    questionId: question.id,
    ...(question.metricKey ? { metricKey: question.metricKey } : {}),
    label: question.text,
    responseCount: total,
    options,
  };
}

/** Percentage distribution of a multiple-choice question (privacy-suppressed). */
export function computeChoiceDistribution(
  question: AssessmentQuestion,
  responses: Pick<AssessmentResponse, "answers">[],
  minResponses = 1,
): Record<string, number> {
  const result = computeChoiceResult(question, responses, minResponses);
  const out: Record<string, number> = {};
  for (const opt of question.options ?? []) out[opt] = 0;
  if (!result) return out;
  for (const o of result.options) if (o.option !== null) out[o.option] = o.percent;
  return out;
}

function hasValidAnswer(question: AssessmentQuestion, answers: Record<string, string | number>): boolean {
  const value = answers[question.id];
  if (question.type === "rating") return isValidRating(value);
  if (question.type === "multiple_choice") return typeof value === "string" && (question.options ?? []).includes(value);
  return typeof value === "string" && value.trim().length >= 3;
}

/** A response counts only if it contains at least one valid answer to a known question. */
export function validResponses<T extends Pick<AssessmentResponse, "answers">>(
  questions: readonly AssessmentQuestion[],
  responses: readonly T[],
): T[] {
  return responses.filter((r) => questions.some((q) => hasValidAnswer(q, r.answers ?? {})));
}

/**
 * Overall satisfaction: the overall_satisfaction metric when visible, else
 * the respondent-weighted mean of visible metrics (each metric weighted by
 * its own response count, never a simple average of averages).
 */
export function overallFromMetrics(
  metrics: readonly MetricValue[],
): { value: number | null; responseCount: number } {
  const overall = metrics.find((m) => m.metricKey === "overall_satisfaction");
  if (overall) return { value: overall.average, responseCount: overall.responseCount };
  const weight = metrics.reduce((s, m) => s + m.responseCount, 0);
  if (!weight) return { value: null, responseCount: 0 };
  return {
    value: round(metrics.reduce((s, m) => s + m.average * m.responseCount, 0) / weight),
    responseCount: weight,
  };
}

export interface ComputeInput {
  clubId: string;
  weekId: string;
  questions: AssessmentQuestion[];
  responses: Pick<AssessmentResponse, "answers">[];
  /** Eligible members frozen when the assessment opened (see DenominatorSource). */
  eligibleMembers: number;
  denominatorSource?: DenominatorSource;
  denominatorSnapshotAt?: number;
  /** Earlier weeks, any order; each metric compares to its newest visible prior week. */
  previousWeeks?: readonly Pick<WeeklyAnalytics, "weekId" | "metrics">[];
  /** @deprecated Use previousWeeks; kept for older callers/tests. */
  previous?: (Pick<WeeklyAnalytics, "metrics"> & Partial<Pick<WeeklyAnalytics, "weekId">>) | null;
  /** Minimum responses before any metric is exposed (privacy). */
  minResponses: number;
  now?: number;
}

/** Each metric, choice option, and trend side must meet minResponses independently. */
export function computeWeeklyAnalytics(input: ComputeInput): Omit<WeeklyAnalytics, "id"> {
  const { clubId, weekId, questions, eligibleMembers } = input;
  const minResponses = effectivePrivacyThreshold(input.minResponses);
  const responses = validResponses(questions, input.responses);
  const base = {
    clubId,
    weekId,
    responseCount: responses.length,
    eligibleMembers,
    responseRate: responseRate(responses.length, eligibleMembers),
    privacyThreshold: minResponses,
    computedAt: input.now ?? Date.now(),
    methodologyVersion: 2,
    ...(input.denominatorSource ? { denominatorSource: input.denominatorSource } : {}),
    ...(input.denominatorSnapshotAt !== undefined
      ? { denominatorSnapshotAt: input.denominatorSnapshotAt }
      : {}),
  };

  // Hide sparse metrics even when total responses meet the threshold.
  const metrics = questions
    .filter((q) => q.type === "rating")
    .map((q) => computeRatingMetric(q, responses))
    .filter((m): m is MetricValue => m !== null && isAggregateVisible(m.responseCount, minResponses));
  const choiceResults = questions
    .filter((q) => q.type === "multiple_choice")
    .map((q) => computeChoiceResult(q, responses, minResponses))
    .filter((c): c is ChoiceResult => c !== null);

  if (metrics.length === 0 && choiceResults.length === 0) {
    return {
      ...base, overallSatisfaction: null, overallResponseCount: 0,
      metrics: [], choiceResults: [], trends: {}, belowThreshold: true,
    };
  }

  const overall = overallFromMetrics(metrics);
  const prior = [...(input.previousWeeks ?? []), ...(input.previous ? [input.previous] : [])]
    .filter((p): p is Pick<WeeklyAnalytics, "weekId" | "metrics"> =>
      typeof p.weekId === "string" && p.weekId < weekId)
    .sort((a, b) => a.weekId.localeCompare(b.weekId));

  const trends: WeeklyAnalytics["trends"] = {};
  for (const m of metrics) {
    // Newest earlier week where this metric itself was privacy-visible.
    for (const week of [...prior].reverse()) {
      const prev = week.metrics.find((p) => p.metricKey === m.metricKey);
      if (!prev || !isAggregateVisible(prev.responseCount, minResponses)) continue;
      const gap = weekGap(week.weekId, weekId);
      if (gap === null || gap < 1) break;
      const change = round(m.average - prev.average);
      trends[m.metricKey] = {
        change, direction: classifyTrend(change), previousWeekId: week.weekId, gapWeeks: gap,
      };
      break;
    }
  }

  return {
    ...base,
    overallSatisfaction: overall.value,
    overallResponseCount: overall.responseCount,
    metrics,
    choiceResults,
    trends,
    belowThreshold: false,
  };
}

/**
 * Compare a metric before/after a recommendation was completed.
 * Wording is deliberately correlational, never causal.
 */
export function measureImprovement(baseline: number, current: number) {
  const change = round(current - baseline);
  const direction = classifyTrend(change);
  const label =
    direction === "improving"
      ? "Score increased after the recommendation was implemented"
      : direction === "declining"
        ? "Score decreased after the recommendation was implemented"
        : "Score remained stable after the recommendation was implemented";
  return { baseline, current, change, direction, label };
}

/** Evidence-based classification used to decide strengths / weaknesses. */
export function classifyMetric(
  metric: MetricValue,
  trend: { change: number; direction: TrendDirection } | undefined,
  thresholds: { low: number; high: number },
): { strength: boolean; weaknessReasons: ("low_score" | "declining_trend")[] } {
  const weaknessReasons: ("low_score" | "declining_trend")[] = [];
  if (metric.average <= thresholds.low) weaknessReasons.push("low_score");
  if (trend?.direction === "declining") weaknessReasons.push("declining_trend");
  return {
    strength: metric.average >= thresholds.high && trend?.direction !== "declining",
    weaknessReasons,
  };
}

/** 0–100 engagement score: half participation (response rate), half satisfaction (1–5 scaled). Null without satisfaction data. */
export function engagementScore(rate: number, satisfaction: number | null): number | null {
  if (satisfaction === null) return null;
  return Math.round((0.5 * Math.min(1, Math.max(0, rate)) + 0.5 * (satisfaction / RATING_MAX)) * 100);
}
