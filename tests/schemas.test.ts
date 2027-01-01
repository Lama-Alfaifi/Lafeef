import { describe, expect, it } from "vitest";
import { analysisSchema, generatedAssessmentSchema, validateAnalysisAgainstMetrics, type AnalysisOutput } from "@/lib/ai/schemas";

const finding = (over = {}) => ({ title: "Low engagement", description: "Engagement is below the club target.", metricKeys: ["engagement"], evidenceType: "low_score" as const, ...over });
const analysis = (over: Partial<AnalysisOutput> = {}): AnalysisOutput => ({
  executive_summary: "A solid week with one weak area.",
  strengths: [finding({ evidenceType: undefined, metricKeys: ["overall_satisfaction"] })],
  areas_for_improvement: [finding()],
  feedback_themes: [],
  recommendations: [{ improvementIndex: 0, problem: "Engagement is low.", evidence: "Average 2.5 out of 5.", recommendation: "Run a short interactive activity each meeting.", expectedGoal: "Raise engagement above 3.5." }],
  ...over,
});

describe("analysis schema", () => {
  it("accepts a well-formed analysis", () => {
    expect(analysisSchema.safeParse(analysis()).success).toBe(true);
  });
  it("requires an evidence type on every area for improvement", () => {
    const bad = analysis({ areas_for_improvement: [finding({ evidenceType: undefined })] });
    expect(analysisSchema.safeParse(bad).success).toBe(false);
  });
  it("rejects themes with fewer than two mentions and non snake_case metric keys", () => {
    expect(analysisSchema.safeParse(analysis({ feedback_themes: [{ theme: "Room size", sentiment: "negative", mentions: 1 }] })).success).toBe(false);
    expect(analysisSchema.safeParse(analysis({ strengths: [finding({ metricKeys: ["Overall Satisfaction"] })] })).success).toBe(false);
  });
});

describe("semantic validation against computed metrics", () => {
  const known = ["overall_satisfaction", "engagement"];
  it("passes when every reference is real", () => {
    expect(validateAnalysisAgainstMetrics(analysis(), known)).toEqual([]);
  });
  it("flags unknown metrics, dangling recommendations and numeric claims without a metric", () => {
    const bad = analysis({
      strengths: [finding({ metricKeys: ["invented_metric"] })],
      areas_for_improvement: [finding({ metricKeys: [], evidenceType: "low_score" })],
      recommendations: [{ improvementIndex: 3, problem: "Problem text here.", evidence: "Evidence text here.", recommendation: "Do something concrete and useful.", expectedGoal: "A measurable goal." }],
    });
    const problems = validateAnalysisAgainstMetrics(bad, known);
    expect(problems).toHaveLength(3);
    expect(problems.join(" ")).toMatch(/unknown metric "invented_metric"/);
    expect(problems.join(" ")).toMatch(/missing improvement area/);
    expect(problems.join(" ")).toMatch(/without a metric/);
  });
  it("allows repeated-feedback areas without a metric", () => {
    const ok = analysis({ areas_for_improvement: [finding({ metricKeys: [], evidenceType: "repeated_feedback" })] });
    expect(validateAnalysisAgainstMetrics(ok, known)).toEqual([]);
  });
});

describe("generated assessment schema", () => {
  const q = (metricKey: string) => ({ type: "rating" as const, text: `How was ${metricKey} this week?`, metricKey, required: true });
  const mc = { type: "multiple_choice" as const, text: "Which format helped most?", metricKey: "preferred_format", options: ["Workshop", "Lecture"], required: true };
  const keys = ["overall_satisfaction", "engagement", "organization", "relevance"];
  it("requires overall_satisfaction and unique metric keys", () => {
    expect(generatedAssessmentSchema.safeParse({ questions: [...keys.map(q), mc] }).success).toBe(true);
    expect(generatedAssessmentSchema.safeParse({ questions: [...["overall_satisfaction", "engagement", "engagement", "relevance"].map(q), mc] }).success).toBe(false);
    expect(generatedAssessmentSchema.safeParse({ questions: [...["a_one", "b_two", "c_three", "d_four"].map(q), mc] }).success).toBe(false);
  });
  it("needs a metric on rating questions and options on multiple choice", () => {
    const noKey = { type: "rating" as const, text: "How was the week overall?", required: true };
    expect(generatedAssessmentSchema.safeParse({ questions: [...keys.map(q), noKey] }).success).toBe(false);
    const badMc = { type: "multiple_choice" as const, text: "Which activity did you enjoy?", required: false };
    expect(generatedAssessmentSchema.safeParse({ questions: [...keys.map(q), badMc] }).success).toBe(false);
    // Mix and required-flag guarantees from the prompt are schema-enforced.
    expect(generatedAssessmentSchema.safeParse({ questions: [...keys.map(q), q("leadership")] }).success).toBe(false);
    expect(generatedAssessmentSchema.safeParse({ questions: [...keys.map(q), { ...mc, options: ["Workshop", " workshop "] }] }).success).toBe(false);
    expect(generatedAssessmentSchema.safeParse({ questions: [...keys.map(q), mc, { type: "short_answer" as const, text: "Anything else to add?", required: true }] }).success).toBe(false);
  });
});