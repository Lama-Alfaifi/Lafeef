import { z } from "zod";
import { ASSESSMENT_MAX_QUESTIONS, ASSESSMENT_MIN_QUESTIONS } from "@/utils/constants";

const metricKey = z.string().regex(/^[a-z][a-z0-9_]{2,40}$/, "metricKey must be snake_case");

const question = z
  .object({
    type: z.enum(["rating", "multiple_choice", "short_answer"]),
    text: z.string().trim().min(8).max(200),
    metricKey: metricKey.optional(),
    /** Justification for a metric key never used before (audit trail, English). */
    newMetricReason: z.string().trim().min(10).max(200).optional(),
    options: z.array(z.string().trim().min(1).max(80)).min(2).max(6).optional(),
    required: z.boolean(),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.type === "rating" || q.type === "multiple_choice") {
      if (!q.metricKey) ctx.addIssue({ code: "custom", message: `${q.type} questions need a metricKey` });
      if (!q.required) ctx.addIssue({ code: "custom", message: `${q.type} questions must be required` });
    }
    if (q.type === "multiple_choice") {
      if (!q.options) ctx.addIssue({ code: "custom", message: "multiple_choice needs options" });
      else {
        const normalized = q.options.map((o) => o.toLowerCase().replace(/\s+/g, " "));
        if (new Set(normalized).size !== normalized.length)
          ctx.addIssue({ code: "custom", message: "duplicate multiple_choice option" });
      }
    } else if (q.options) {
      ctx.addIssue({ code: "custom", message: "only multiple_choice questions have options" });
    }
    if (q.type === "short_answer") {
      if (q.required) ctx.addIssue({ code: "custom", message: "short_answer questions must be optional" });
      if (q.metricKey) ctx.addIssue({ code: "custom", message: "short_answer questions have no metricKey" });
    }
  });

export const generatedAssessmentSchema = z
  .object({
    questions: z.array(question).min(ASSESSMENT_MIN_QUESTIONS).max(ASSESSMENT_MAX_QUESTIONS),
  })
  .strict()
  .superRefine((a, ctx) => {
    const keys = a.questions.map((q) => q.metricKey).filter(Boolean);
    if (new Set(keys).size !== keys.length)
      ctx.addIssue({ code: "custom", message: "duplicate metricKey" });
    if (!a.questions.some((q) => q.type === "rating" && q.metricKey === "overall_satisfaction"))
      ctx.addIssue({ code: "custom", message: "must include overall_satisfaction rating" });
    const ratings = a.questions.filter((q) => q.type === "rating").length;
    const choices = a.questions.filter((q) => q.type === "multiple_choice").length;
    const shorts = a.questions.filter((q) => q.type === "short_answer").length;
    // The prompt's mix, enforced deterministically.
    if (ratings < 3 || ratings < Math.ceil(a.questions.length / 2))
      ctx.addIssue({ code: "custom", message: "mostly rating questions required" });
    if (choices < 1 || choices > 2)
      ctx.addIssue({ code: "custom", message: "1-2 multiple_choice questions required" });
    if (shorts > 2)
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
    .array(z.object({ theme: z.string().min(3).max(80), sentiment: z.enum(["positive", "negative", "mixed"]), mentions: z.number().int().min(2).max(1000) }))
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
