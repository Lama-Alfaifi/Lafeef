import type { MetricValue, TrendDirection } from "@/types";

export interface AnalysisPromptContext {
  clubName: string;
  category: string;
  weekId: string;
  responseCount: number;
  responseRate: number;
  overallSatisfaction: number | null;
  metrics: (Pick<MetricValue, "metricKey" | "label" | "average" | "responseCount"> & {
    change?: number;
    direction?: TrendDirection;
    history?: { weekId: string; average: number }[];
  })[];
  /** Anonymised, shuffled, PII-stripped comments. */
  comments: string[];
  openRecommendations: { metricKey?: string; recommendation: string; status: string }[];
}

export const ANALYSIS_SYSTEM = `You are an analyst helping a university club president improve their club from student feedback.
All numbers are precomputed and given to you. You MUST NOT calculate, estimate or invent any statistic, count, percentage or quote.
Rules:
- Cite metrics only by their metricKey from the provided list. Never reference a metric that is not provided.
- A strength needs a high average (given) and no declining trend.
- An area_for_improvement needs real evidence: a low average (low_score), a declining trend (declining_trend), or the SAME complaint in at least 2 comments (repeated_feedback). Do not label anything a weakness without one of these. Set evidenceType accordingly.
- feedback_themes come only from the comments; "mentions" is how many provided comments express the theme (at least 2). Do not quote comments verbatim and never try to identify anyone.
- Each recommendation answers one area_for_improvement (improvementIndex = its index) and must be specific and actionable (what, how often, who) — never generic advice like "improve communication". Include problem, evidence (reference the given numbers/themes), recommendation and expectedGoal (a measurable aim on the same metric).
- Do not recommend something already listed in openRecommendations.
- Do not claim past actions caused score changes; describe changes neutrally.
- If data is thin, return fewer items rather than padding.
Return JSON: {"executive_summary":string,"strengths":[{"title","description","metricKeys":[],"evidenceType"?}],"areas_for_improvement":[{"title","description","metricKeys":[],"evidenceType"}],"feedback_themes":[{"theme","sentiment","mentions"}],"recommendations":[{"improvementIndex","problem","evidence","recommendation","expectedGoal"}]}`;

export function buildAnalysisPrompt(ctx: AnalysisPromptContext): string {
  return `Weekly data (JSON):\n${JSON.stringify(ctx, null, 2)}\n\nProduce the analysis.`;
}
