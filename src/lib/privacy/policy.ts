import { prepareComments, sanitizeFeedback } from "@/lib/ai/sanitize";
import type { ChoiceOptionResult, ChoiceResult, MetricValue, WeeklyAnalytics } from "@/types";
import { weekGap } from "@/utils/dates";

/** Central privacy policy for aggregate feedback. */
export const DEFAULT_PRIVACY_THRESHOLD = 5;
export const PRODUCTION_PRIVACY_FLOOR = 5;

export function resolvePrivacyThreshold(
  raw: string | undefined,
  nodeEnv: string | undefined = process.env.NODE_ENV,
  fallback = DEFAULT_PRIVACY_THRESHOLD,
): number {
  const text = raw?.trim();
  const parsed = text && /^\d+$/.test(text) ? Number(text) : fallback;
  const valid = Number.isInteger(parsed) && parsed >= 1 ? parsed : fallback;
  return nodeEnv === "production" ? Math.max(valid, PRODUCTION_PRIVACY_FLOOR) : valid;
}

export function effectivePrivacyThreshold(
  configured: number | undefined,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): number {
  const valid = configured !== undefined && Number.isInteger(configured) && configured >= 1
    ? configured
    : DEFAULT_PRIVACY_THRESHOLD;
  return nodeEnv === "production" ? Math.max(valid, PRODUCTION_PRIVACY_FLOOR) : valid;
}

export const isAggregateVisible = (count: number, threshold: number) =>
  Number.isFinite(count) && count >= effectivePrivacyThreshold(threshold);

export function visibleMetrics(metrics: readonly MetricValue[], threshold: number): MetricValue[] {
  return metrics.filter((m) => isAggregateVisible(m.responseCount, threshold));
}


/**
 * Apply the privacy threshold per multiple-choice option. Options below the
 * threshold merge into one suppressed bucket; if the bucket is still below
 * the threshold, smallest visible options merge too, so the bucket cannot be
 * recovered by subtracting visible options from the total.
 */
export function suppressChoiceOptions(
  options: readonly { option: string | null; count: number; suppressedOptions?: number }[],
  total: number,
  minResponses: number,
): ChoiceOptionResult[] | null {
  const threshold = effectivePrivacyThreshold(minResponses);
  if (!isAggregateVisible(total, threshold) || total <= 0) return null;
  const visible: { option: string; count: number }[] = [];
  let suppressedCount = 0;
  let suppressedOptions = 0;
  for (const o of options) {
    if (o.option !== null && o.count >= threshold) visible.push({ option: o.option, count: o.count });
    else {
      suppressedCount += o.count;
      suppressedOptions += o.suppressedOptions ?? 1;
    }
  }
  visible.sort((a, b) => a.count - b.count);
  while (suppressedCount > 0 && suppressedCount < threshold && visible.length > 0) {
    const smallest = visible.shift()!;
    suppressedCount += smallest.count;
    suppressedOptions += 1;
  }
  if (suppressedCount > 0 && suppressedCount < threshold) return null;
  // A bucket-only result carries no information beyond the total; hide it.
  if (visible.length === 0) return null;
  const rows: ChoiceOptionResult[] = visible
    .sort((a, b) => b.count - a.count || a.option.localeCompare(b.option))
    .map((o) => ({ option: o.option, count: o.count, percent: Math.round((o.count / total) * 1000) / 10 }));
  if (suppressedCount > 0) {
    rows.push({
      option: null, count: suppressedCount,
      percent: Math.round((suppressedCount / total) * 1000) / 10, suppressedOptions,
    });
  }
  return rows.length ? rows : null;
}

/** Re-apply the current threshold to a stored choice result. */
export function sanitizeChoiceResult(result: ChoiceResult, threshold: number): ChoiceResult | null {
  const options = suppressChoiceOptions(result.options ?? [], result.responseCount, threshold);
  return options ? { ...result, options } : null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Re-apply the current policy before display or export. */
export function sanitizeAnalytics<T extends WeeklyAnalytics>(analytics: T, threshold?: number): T {
  const limit = effectivePrivacyThreshold(threshold ?? analytics.privacyThreshold);
  const metrics = analytics.belowThreshold ? [] : visibleMetrics(analytics.metrics ?? [], limit);
  const visibleKeys = new Set(metrics.map((m) => m.metricKey));
  // Legacy trends without a comparison week are dropped: their period is unknown.
  const trends = Object.fromEntries(
    Object.entries(analytics.trends ?? {}).filter(([key, trend]) =>
      visibleKeys.has(key)
      && typeof trend?.previousWeekId === "string"
      && weekGap(trend.previousWeekId, analytics.weekId) === trend.gapWeeks
      && trend.gapWeeks >= 1),
  ) as WeeklyAnalytics["trends"];
  const choiceResults = analytics.belowThreshold
    ? []
    : (analytics.choiceResults ?? [])
        .map((c) => sanitizeChoiceResult(c, limit))
        .filter((c): c is ChoiceResult => c !== null);
  const overallMetric = metrics.find((m) => m.metricKey === "overall_satisfaction");
  const weight = metrics.reduce((sum, m) => sum + m.responseCount, 0);
  const overallSatisfaction = overallMetric
    ? overallMetric.average
    : weight
      ? round2(metrics.reduce((sum, m) => sum + m.average * m.responseCount, 0) / weight)
      : null;
  const belowThreshold = metrics.length === 0 && choiceResults.length === 0;
  return {
    ...analytics,
    metrics,
    choiceResults,
    trends,
    overallSatisfaction,
    overallResponseCount: overallMetric ? overallMetric.responseCount : weight,
    belowThreshold,
    privacyThreshold: limit,
    report: belowThreshold ? null : analytics.report,
  };
}

export interface CommentResponseLike {
  userId?: string;
  answers: Record<string, string | number>;
}

/** Release comments to the LLM only after enough distinct respondents contribute. */
export function commentsForLlm(
  responses: readonly CommentResponseLike[],
  textQuestionIds: readonly string[],
  knownNames: readonly string[],
  threshold: number,
  caps: { maxComments?: number; maxCommentChars?: number } = {},
): { comments: string[]; respondentCount: number } {
  const byRespondent = new Map<string, string[]>();
  responses.forEach((response, index) => {
    const cleaned = textQuestionIds
      .map((id) => response.answers[id])
      .filter((v): v is string => typeof v === "string")
      .map((text) => sanitizeFeedback(text, [...knownNames], caps.maxCommentChars ?? 500))
      .filter((text) => text.length >= 3);
    if (cleaned.length) byRespondent.set(response.userId ?? `response-${index}`, cleaned);
  });
  const respondentCount = byRespondent.size;
  if (!isAggregateVisible(respondentCount, threshold)) return { comments: [], respondentCount };
  // A sample smaller than the privacy threshold would weaken the aggregate.
  const maxCount = Math.max(caps.maxComments ?? Number.POSITIVE_INFINITY, effectivePrivacyThreshold(threshold));
  return {
    comments: prepareComments([...byRespondent.values()].flat(), [...knownNames], {
      maxCount: Number.isFinite(maxCount) ? maxCount : undefined,
      maxChars: caps.maxCommentChars ?? 500,
    }),
    respondentCount,
  };
}
