import { z } from "zod";
import { ASSESSMENT_MAX_QUESTIONS, ASSESSMENT_MIN_QUESTIONS } from "@/utils/constants";

const metricKey = z.string().regex(/^[a-z][a-z0-9_]{2,40}$/, "metricKey must be snake_case");

const question = z
  .object({
    type: z.enum(["rating", "multiple_choice", "short_answer"]),
    text: z.string().min(8).max(200),
    metricKey: metricKey.optional(),
    options: z.array(z.string().min(1).max(80)).min(2).max(6).optional(),
    required: z.boolean(),
  })
  .superRefine((q, ctx) => {
    if (q.type === "rating" && !q.metricKey)
      ctx.addIssue({ code: "custom", message: "rating questions need a metricKey" });
    if (q.type === "multiple_choice" && !q.options)
      ctx.addIssue({ code: "custom", message: "multiple_choice needs options" });
  });

export const generatedAssessmentSchema = z
  .object({
    questions: z.array(question).min(ASSESSMENT_MIN_QUESTIONS).max(ASSESSMENT_MAX_QUESTIONS),
  })
  .superRefine((a, ctx) => {
    const keys = a.questions.map((q) => q.metricKey).filter(Boolean);
    if (new Set(keys).size !== keys.length)
      ctx.addIssue({ code: "custom", message: "duplicate metricKey" });
    if (!a.questions.some((q) => q.metricKey === "overall_satisfaction"))
      ctx.addIssue({ code: "custom", message: "must include overall_satisfaction rating" });
    if (a.questions.filter((q) => q.type === "short_answer").length > 2)
      ctx.addIssue({ code: "custom", message: "at most 2 short-answer questions" });
  });
export type GeneratedAssessment = z.infer<typeof generatedAssessmentSchema>;

const finding = z.object({
  title: z.string().min(3).max(120),
  description: z.string().min(10).max(500),
  /** Must reference metrics that exist in the analytics passed to the model. */
  metricKeys: z.array(metricKey).max(4),
  evidenceType: z.enum(["low_score", "declining_trend", "repeated_feedback"]).optional(),
});

export const analysisSchema = z.object({
  executive_summary: z.string().min(10).max(600),
  strengths: z.array(finding).max(4),
  areas_for_improvement: z.array(finding.extend({ evidenceType: z.enum(["low_score", "declining_trend", "repeated_feedback"]) })).max(4),
  feedback_themes: z
    .array(z.object({ theme: z.string().min(3).max(80), sentiment: z.enum(["positive", "negative", "mixed"]), mentions: z.number().int().min(2) }))
    .max(6),
  recommendations: z
    .array(
      z.object({
        /** Index into areas_for_improvement this recommendation answers. */
        improvementIndex: z.number().int().min(0),
        problem: z.string().min(10).max(300),
        evidence: z.string().min(10).max(400),
        recommendation: z.string().min(20).max(500),
        expectedGoal: z.string().min(10).max(300),
      }),
    )
    .max(4),
});
export type AnalysisOutput = z.infer<typeof analysisSchema>;

/**
 * Semantic validation the schema cannot express: every referenced metric must
 * exist in the deterministic analytics, and every recommendation must point at
 * a real improvement area. Returns a list of problems (empty = valid).
 */
export function validateAnalysisAgainstMetrics(out: AnalysisOutput, knownMetricKeys: string[]): string[] {
  const known = new Set(knownMetricKeys);
  const problems: string[] = [];
  for (const f of [...out.strengths, ...out.areas_for_improvement])
    for (const k of f.metricKeys) if (!known.has(k)) problems.push(`unknown metric "${k}" in "${f.title}"`);
  for (const [i, r] of out.recommendations.entries())
    if (r.improvementIndex >= out.areas_for_improvement.length)
      problems.push(`recommendation ${i} points to a missing improvement area`);
  for (const a of out.areas_for_improvement)
    if (a.evidenceType !== "repeated_feedback" && a.metricKeys.length === 0)
      problems.push(`"${a.title}" claims numeric evidence without a metric`);
  return problems;
}
