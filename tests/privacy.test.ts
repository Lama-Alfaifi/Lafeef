import { describe, expect, it } from "vitest";
import { computeWeeklyAnalytics } from "@/lib/analytics";
import { commentsForLlm, resolvePrivacyThreshold, sanitizeAnalytics } from "@/lib/privacy/policy";
import type { AssessmentQuestion, WeeklyAnalytics } from "@/types";

const rating = (id: string, metricKey: string): AssessmentQuestion => ({ id, type: "rating", text: id, metricKey, required: false });

describe("central privacy policy", () => {
  it("clamps production threshold to the safe floor", () => {
    expect(resolvePrivacyThreshold("1", "production")).toBe(5);
    expect(resolvePrivacyThreshold("3", "production")).toBe(5);
    expect(resolvePrivacyThreshold("8", "production")).toBe(8);
    expect(resolvePrivacyThreshold("2", "test")).toBe(2);
    expect(resolvePrivacyThreshold("bad", "production")).toBe(5);
  });

  it("hides a sparse metric even when total valid responses meet the threshold", () => {
    const responses: { answers: Record<string, string | number> }[] = [
      { answers: { a: 5, b: 1 } },
      { answers: { a: 4 } },
      { answers: { a: 4 } },
      { answers: { a: 3 } },
      { answers: { a: 5 } },
      { answers: {} },
      { answers: { a: 99, b: "x" } },
    ];
    const res = computeWeeklyAnalytics({
      clubId: "c", weekId: "2026-W40", questions: [rating("a", "hands_on"), rating("b", "overall_satisfaction")],
      responses, eligibleMembers: 10, minResponses: 5,
      previousWeeks: [{ weekId: "2026-W38", metrics: [
        { metricKey: "hands_on", label: "a", average: 3, responseCount: 5, distribution: {} },
        { metricKey: "overall_satisfaction", label: "b", average: 3, responseCount: 1, distribution: {} },
      ] }],
    });
    expect(res.responseCount).toBe(5);
    expect(res.metrics.map((m) => m.metricKey)).toEqual(["hands_on"]);
    expect(res.trends).toEqual({ hands_on: { change: 1.2, direction: "improving", previousWeekId: "2026-W38", gapWeeks: 2 } });
    expect(res.overallSatisfaction).toBe(4.2);
    expect(res.belowThreshold).toBe(false);
  });

  it("re-applies the threshold to stored analytics for display/export", () => {
    const stored: WeeklyAnalytics = {
      id: "c_w", clubId: "c", weekId: "2026-W40", responseCount: 6, eligibleMembers: 10, responseRate: 0.6,
      overallSatisfaction: 1, belowThreshold: false, computedAt: 0,
      metrics: [
        { metricKey: "hands_on", label: "Hands on", average: 4, responseCount: 6, distribution: { "4": 6 } },
        { metricKey: "overall_satisfaction", label: "Overall", average: 1, responseCount: 1, distribution: { "1": 1 } },
      ],
      trends: { hands_on: { change: 0.5, direction: "improving", previousWeekId: "2026-W39", gapWeeks: 1 }, overall_satisfaction: { change: -2, direction: "declining", previousWeekId: "2026-W39", gapWeeks: 1 } },
    };
    const safe = sanitizeAnalytics(stored, 5);
    expect(safe.metrics.map((m) => m.metricKey)).toEqual(["hands_on"]);
    expect(safe.trends).toEqual({ hands_on: { change: 0.5, direction: "improving", previousWeekId: "2026-W39", gapWeeks: 1 } });
    expect(safe.overallSatisfaction).toBe(4);
  });

  it("does not send comments to the LLM below the distinct-respondent threshold", () => {
    const responses: { userId: string; answers: Record<string, string | number> }[] = [
      { userId: "u1", answers: { t1: "great session", t2: "more time please" } },
      { userId: "u2", answers: { t1: "good" } },
      { userId: "u3", answers: { t1: "  " } },
      { userId: "u4", answers: {} },
    ];
    expect(commentsForLlm(responses, ["t1", "t2"], [], 5)).toEqual({ comments: [], respondentCount: 2 });
    const visible = commentsForLlm(
      ["one comment", "two comment", "three comment", "four comment", "five comment"].map((text, i) => ({ userId: `u${i}`, answers: { t1: text } })),
      ["t1"], [], 5,
    );
    expect(visible.respondentCount).toBe(5);
    expect(visible.comments).toHaveLength(5);
  });
});
