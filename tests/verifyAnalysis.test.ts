import { describe, expect, it } from "vitest";
import { containsCausalClaim, extractNumbers, verifyAnalysisOutput, verifyGeneratedAssessment } from "@/lib/ai/verify";
import type { AnalysisOutput } from "@/lib/ai/schemas";
import type { MetricValue } from "@/types";

const metric = (metricKey: string, label: string, average: number, responseCount = 20): MetricValue => ({
  metricKey, label, average, responseCount, distribution: {},
});

const ctx = {
  metrics: [
    metric("overall_satisfaction", "Overall satisfaction", 4.2),
    metric("engagement", "Engagement", 2.5),
    metric("communication", "Communication", 3.8),
  ],
  trends: {
    overall_satisfaction: { change: 0.1, direction: "stable" as const },
    engagement: { change: -0.5, direction: "declining" as const },
    communication: { change: 0, direction: "stable" as const },
  },
  responseCount: 20,
  responseRate: 0.5,
  eligibleMembers: 40,
  overallSatisfaction: 4.2,
  weekId: "2026-W40",
  commentRespondents: 12,
  commentsIncluded: 12,
  comments: ["sessions feel rushed and we need more time for practice", "great energy"],
  historyAverages: [3.0],
  openRecommendations: [{ recommendation: "Send a weekly reminder message to all members", metricKey: "communication" }],
  fallbackSummary: "Analysis for 2026-W40 is based on 20 aggregated responses.",
};

const valid = (): AnalysisOutput => ({
  executive_summary: "Overall satisfaction is 4.2 out of 5, with a 50% response rate from 20 responses.",
  strengths: [{ title: "Satisfaction is high", description: "Overall satisfaction averaged 4.2.", metricKeys: ["overall_satisfaction"] }],
  areas_for_improvement: [{ title: "Engagement is low", description: "Engagement averaged 2.5 and fell by 0.5.", metricKeys: ["engagement"], evidenceType: "low_score" }],
  feedback_themes: [{ theme: "Sessions feel rushed", sentiment: "negative", mentions: 3 }],
  recommendations: [{
    improvementIndex: 0,
    problem: "Engagement is the weakest area.",
    evidence: "Engagement averaged 2.5 out of 5 across 20 responses.",
    recommendation: "Run a 15 minute interactive activity at the start of each meeting, led by the vice president.",
    expectedGoal: "Raise engagement from 2.5 to at least 3.5 next week.",
  }],
});

describe("causal claim detection", () => {
  it("flags English and Arabic causal phrasing, allows neutral wording", () => {
    for (const text of [
      "Satisfaction rose because of the workshop",
      "The increase was due to better planning",
      "Thanks to the new format, scores improved",
      "ارتفع الرضا بسبب الورشة",
      "تحسن التقييم بفضل التنظيم الجديد",
      "أدى إلى ارتفاع المشاركة",
    ]) expect(containsCausalClaim(text), text).toBe(true);
    for (const text of [
      "Satisfaction increased after the workshop",
      "ارتفع الرضا بعد الورشة",
      "Engagement remained stable this week",
    ]) expect(containsCausalClaim(text), text).toBe(false);
  });
  it("extracts Western and Arabic-Indic numbers with percents", () => {
    expect(extractNumbers("average ٤٫٢ and ٥٠٪ of 20").map((n) => [n.value, n.isPercent]))
      .toEqual([[4.2, false], [50, true], [20, false]]);
  });
});

describe("analysis output verification", () => {
  it("keeps a fully supported analysis intact", () => {
    const { output, report } = verifyAnalysisOutput(valid(), ctx);
    expect(output.strengths).toHaveLength(1);
    expect(output.areas_for_improvement).toHaveLength(1);
    expect(output.feedback_themes).toHaveLength(1);
    expect(output.recommendations).toHaveLength(1);
    expect(report).toMatchObject({ droppedStrengths: 0, droppedAreas: 0, droppedThemes: 0, droppedRecommendations: 0, repairedSummary: false, reasons: [] });
  });

  it("repairs an unsupported summary instead of publishing invented numbers", () => {
    const out = valid();
    out.executive_summary = "Satisfaction jumped to 4.9 because 87% of members loved the new format.";
    const { output, report } = verifyAnalysisOutput(out, ctx);
    expect(output.executive_summary).toBe(ctx.fallbackSummary);
    expect(report.repairedSummary).toBe(true);
    expect(report.reasons).toContain("causal_claim");
    expect(report.reasons).toContain("unsupported_percent");
  });

  it("drops findings with invented numbers, causal claims or unknown metrics; prunes bad citations", () => {
    const out = valid();
    out.strengths = [
      { title: "Great", description: "Overall satisfaction hit 4.9 this week.", metricKeys: ["overall_satisfaction"] },
      { title: "Solid", description: "Overall satisfaction is strong thanks to leadership.", metricKeys: ["overall_satisfaction"] },
      { title: "Real strength", description: "Overall satisfaction averaged 4.2.", metricKeys: ["overall_satisfaction", "invented_metric", "engagement"] },
    ];
    const { output, report } = verifyAnalysisOutput(out, ctx);
    expect(output.strengths).toHaveLength(1);
    expect(output.strengths[0]!.metricKeys).toEqual(["overall_satisfaction"]);
    expect(report.droppedStrengths).toBe(2);
    expect(report.prunedMetricKeys).toBeGreaterThanOrEqual(2);
    expect(report.reasons).toContain("unknown_metric");
  });

  it("verifies mentions against distinct respondents and included comments", () => {
    const out = valid();
    out.feedback_themes = [
      { theme: "Rushed sessions", sentiment: "negative", mentions: 13 },
      { theme: "More practice time", sentiment: "mixed", mentions: 12 },
      { theme: "Sessions feel rushed and we need more time for practice", sentiment: "negative", mentions: 2 },
    ];
    const { output, report } = verifyAnalysisOutput(out, ctx);
    expect(output.feedback_themes.map((t) => t.theme)).toEqual(["More practice time"]);
    expect(report.reasons).toContain("mentions_out_of_range");
    expect(report.reasons).toContain("verbatim_quote");

    const noComments = verifyAnalysisOutput(valid(), { ...ctx, commentsIncluded: 0, commentRespondents: 0, comments: [] });
    expect(noComments.output.feedback_themes).toEqual([]);
  });

  it("drops recommendations with inconsistent goals, mismatched evidence or duplicates", () => {
    const base = valid().recommendations[0]!;
    const out = valid();
    out.recommendations = [
      { ...base, expectedGoal: "Raise engagement to 2.0 next week." },
      { ...base, problem: "Communication needs work.", evidence: "Communication averaged 3.8 out of 5." },
      { ...base, recommendation: "Send a weekly reminder message to all members every week" },
      { ...base, improvementIndex: 3 },
      base,
    ];
    const { output, report } = verifyAnalysisOutput(out, ctx);
    expect(output.recommendations).toHaveLength(1);
    expect(report.droppedRecommendations).toBe(4);
    expect(report.reasons).toContain("goal_not_above_baseline");
    expect(report.reasons).toContain("duplicate_recommendation");
    expect(report.reasons).toContain("recommendation_without_area");
  });

  it("reindexes recommendations when an earlier area is dropped", () => {
    const out = valid();
    out.areas_for_improvement = [
      { title: "Invented weakness", description: "Communication averaged 1.2.", metricKeys: ["communication"], evidenceType: "low_score" },
      ...out.areas_for_improvement,
    ];
    out.recommendations = [{ ...out.recommendations[0]!, improvementIndex: 1 }];
    const { output } = verifyAnalysisOutput(out, ctx);
    expect(output.areas_for_improvement).toHaveLength(1);
    expect(output.recommendations[0]!.improvementIndex).toBe(0);
  });

  it("flags unsupported counts and majority claims in factual text", () => {
    const out = valid();
    out.strengths = [
      { title: "Popular", description: "Most members rated overall satisfaction highly.", metricKeys: ["overall_satisfaction"] },
      { title: "Counted", description: "Overall satisfaction was praised by 17 students.", metricKeys: ["overall_satisfaction"] },
      { title: "Spelled", description: "Seven students praised overall satisfaction.", metricKeys: ["overall_satisfaction"] },
    ];
    const { output, report } = verifyAnalysisOutput(out, ctx);
    expect(output.strengths).toEqual([]);
    expect(report.reasons).toContain("unsupported_quantifier");
    expect(report.reasons).toContain("unsupported_count");
  });

  it("accepts Arabic factual text with supported numbers", () => {
    const out = valid();
    out.executive_summary = "بلغ متوسط الرضا العام ٤٫٢ من ٥، وبلغت نسبة الاستجابة ٥٠٪.";
    const { output, report } = verifyAnalysisOutput(out, ctx);
    expect(output.executive_summary).toBe(out.executive_summary);
    expect(report.repairedSummary).toBe(false);
  });
});

describe("generated assessment verification", () => {
  const question = (text: string, metricKey?: string) => ({ type: "rating" as const, text, metricKey, required: true });
  it("accepts a clean assessment and checks focus metrics", () => {
    const out = { questions: [question("How satisfied are you overall?", "overall_satisfaction"), question("How engaging was it?", "engagement")] };
    expect(verifyGeneratedAssessment(out, { focusMetricKeys: ["engagement"] })).toEqual([]);
    expect(verifyGeneratedAssessment(out, { focusMetricKeys: ["communication"] })).toContain("missing_focus_metric");
  });
  it("rejects duplicates, personal-data questions and links", () => {
    const out = { questions: [
      question("How was the session?", "overall_satisfaction"),
      question("How was the session?", "engagement"),
      { type: "short_answer" as const, text: "What is your email address?", required: false },
      { type: "short_answer" as const, text: "See https://example.com and comment", required: false },
    ] };
    const problems = verifyGeneratedAssessment(out);
    expect(problems).toContain("duplicate_question");
    expect(problems).toContain("personal_data_question");
    expect(problems).toContain("link_or_contact");
  });
});
