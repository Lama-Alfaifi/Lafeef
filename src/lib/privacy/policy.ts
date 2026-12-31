import { prepareComments, sanitizeFeedback } from "@/lib/ai/sanitize";
import type { MetricValue, WeeklyAnalytics } from "@/types";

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

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Re-apply the current policy before display or export. */
export function sanitizeAnalytics<T extends WeeklyAnalytics>(analytics: T, threshold?: number): T {
  const limit = effectivePrivacyThreshold(threshold ?? analytics.privacyThreshold);
  const metrics = analytics.belowThreshold ? [] : visibleMetrics(analytics.metrics ?? [], limit);
  const visibleKeys = new Set(metrics.map((m) => m.metricKey));
  const trends = Object.fromEntries(
    Object.entries(analytics.trends ?? {}).filter(([key]) => visibleKeys.has(key)),
  ) as WeeklyAnalytics["trends"];
  const overallMetric = metrics.find((m) => m.metricKey === "overall_satisfaction");
  const overallSatisfaction = overallMetric
    ? overallMetric.average
    : metrics.length
      ? round2(metrics.reduce((sum, m) => sum + m.average, 0) / metrics.length)
      : null;
  return {
    ...analytics,
    metrics,
    trends,
    overallSatisfaction,
    belowThreshold: metrics.length === 0,
    privacyThreshold: limit,
    report: metrics.length === 0 ? null : analytics.report,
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
): { comments: string[]; respondentCount: number } {
  const byRespondent = new Map<string, string[]>();
  responses.forEach((response, index) => {
    const cleaned = textQuestionIds
      .map((id) => response.answers[id])
      .filter((v): v is string => typeof v === "string")
      .map((text) => sanitizeFeedback(text, [...knownNames]))
      .filter((text) => text.length >= 3);
    if (cleaned.length) byRespondent.set(response.userId ?? `response-${index}`, cleaned);
  });
  const respondentCount = byRespondent.size;
  if (!isAggregateVisible(respondentCount, threshold)) return { comments: [], respondentCount };
  return {
    comments: prepareComments([...byRespondent.values()].flat(), [...knownNames]),
    respondentCount,
  };
}
