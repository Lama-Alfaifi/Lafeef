import type {
  AssessmentQuestion,
  AssessmentResponse,
  MetricValue,
  TrendDirection,
  WeeklyAnalytics,
} from "@/types";
import { RATING_MAX, RATING_MIN, TREND_DELTA } from "@/utils/constants";
import { effectivePrivacyThreshold, isAggregateVisible } from "@/lib/privacy/policy";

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

export function responseRate(responses: number, eligibleMembers: number): number {
  if (eligibleMembers <= 0) return 0;
  return round(Math.min(1, responses / eligibleMembers), 4);
}

function isValidRating(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= RATING_MIN && v <= RATING_MAX;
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
  for (const v of values) distribution[String(Math.round(v))]! += 1;

  return {
    metricKey: question.metricKey ?? question.id,
    label: question.text,
    average: round(values.reduce((a, b) => a + b, 0) / values.length),
    responseCount: values.length,
    distribution,
  };
}

/** Percentage distribution of a multiple-choice question (values sum to ~100). */
export function computeChoiceDistribution(
  question: AssessmentQuestion,
  responses: Pick<AssessmentResponse, "answers">[],
  minResponses = 1,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const opt of question.options ?? []) counts[opt] = 0;
  let total = 0;
  for (const r of responses) {
    const a = r.answers[question.id];
    if (typeof a === "string" && a in counts) {
      counts[a]! += 1;
      total += 1;
    }
  }
  const out: Record<string, number> = {};
  const visible = isAggregateVisible(total, minResponses);
  for (const [k, v] of Object.entries(counts)) out[k] = visible && total ? round((v / total) * 100, 1) : 0;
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

export interface ComputeInput {
  clubId: string;
  weekId: string;
  questions: AssessmentQuestion[];
  responses: Pick<AssessmentResponse, "answers">[];
  /** Approved members at the time of the assessment. */
  eligibleMembers: number;
  previous?: Pick<WeeklyAnalytics, "metrics"> | null;
  /** Minimum responses before any metric is exposed (privacy). */
  minResponses: number;
  now?: number;
}

/** Each metric, distribution, and trend must meet minResponses independently. */
export function computeWeeklyAnalytics(input: ComputeInput): Omit<WeeklyAnalytics, "id"> {
  const { clubId, weekId, questions, eligibleMembers, previous } = input;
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
  };

  // Hide sparse metrics even when total responses meet the threshold.
  const metrics = questions
    .filter((q) => q.type === "rating")
    .map((q) => computeRatingMetric(q, responses))
    .filter((m): m is MetricValue => m !== null && isAggregateVisible(m.responseCount, minResponses));

  if (metrics.length === 0) {
    return { ...base, overallSatisfaction: null, metrics: [], trends: {}, belowThreshold: true };
  }

  const overall =
    metrics.find((m) => m.metricKey === "overall_satisfaction")?.average ??
    round(metrics.reduce((s, m) => s + m.average, 0) / metrics.length);

  const trends: WeeklyAnalytics["trends"] = {};
  for (const m of metrics) {
    const prev = previous?.metrics.find((p) => p.metricKey === m.metricKey);
    if (!prev || !isAggregateVisible(prev.responseCount, minResponses)) continue;
    const change = round(m.average - prev.average);
    trends[m.metricKey] = { change, direction: classifyTrend(change) };
  }

  return { ...base, overallSatisfaction: overall, metrics, trends, belowThreshold: false };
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
