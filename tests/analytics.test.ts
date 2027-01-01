import { describe, expect, it } from "vitest";
import {
  classifyTrend,
  computeChoiceDistribution,
  computeRatingMetric,
  computeWeeklyAnalytics,
  engagementScore,
  measureImprovement,
  responseRate,
} from "@/lib/analytics";
import { getIsoWeekId, getPreviousWeekId } from "@/utils/dates";
import type { AssessmentQuestion } from "@/types";

const q = (id: string, metricKey: string): AssessmentQuestion => ({
  id,
  type: "rating",
  text: id,
  metricKey,
  required: true,
});
const r = (answers: Record<string, string | number>) => ({ answers });

describe("trend rules", () => {
  it("classifies by fixed delta", () => {
    expect(classifyTrend(0.3)).toBe("improving");
    expect(classifyTrend(-0.3)).toBe("declining");
    expect(classifyTrend(0.29)).toBe("stable");
  });
});

describe("rating metric", () => {
  it("averages, builds distribution, ignores invalid answers", () => {
    const m = computeRatingMetric(q("a", "k"), [r({ a: 5 }), r({ a: 4 }), r({ a: 9 }), r({})])!;
    expect(m.average).toBe(4.5);
    expect(m.responseCount).toBe(2);
    expect(m.distribution["5"]).toBe(1);
  });
  it("returns null with no valid answers", () => {
    expect(computeRatingMetric(q("a", "k"), [r({})])).toBeNull();
  });
});

describe("choice distribution", () => {
  it("returns percentages", () => {
    const question: AssessmentQuestion = {
      id: "c", type: "multiple_choice", text: "c", options: ["x", "y"], required: true,
    };
    expect(computeChoiceDistribution(question, [r({ c: "x" }), r({ c: "x" }), r({ c: "y" }), r({ c: "x" })]))
      .toEqual({ x: 75, y: 25 });
  });
});

describe("weekly analytics", () => {
  const questions = [q("a", "hands_on"), q("b", "overall_satisfaction")];
  const responses = [1, 2, 3, 4, 5].map((n) => r({ a: n, b: 4 }));

  it("hides metrics below the privacy threshold", () => {
    const res = computeWeeklyAnalytics({
      clubId: "c", weekId: "w", questions, responses: responses.slice(0, 2),
      eligibleMembers: 10, minResponses: 5,
    });
    expect(res.belowThreshold).toBe(true);
    expect(res.metrics).toEqual([]);
  });

  it("computes metrics, rate and trends vs previous week", () => {
    const res = computeWeeklyAnalytics({
      clubId: "c", weekId: "2026-W41", questions, responses, eligibleMembers: 10, minResponses: 5,
      previousWeeks: [{ weekId: "2026-W40", metrics: [{ metricKey: "hands_on", label: "", average: 2, responseCount: 5, distribution: {} }] }],
    });
    expect(res.responseRate).toBe(0.5);
    expect(res.overallSatisfaction).toBe(4);
    expect(res.trends.hands_on).toEqual({ change: 1, direction: "improving", previousWeekId: "2026-W40", gapWeeks: 1 });
  });
});

describe("misc", () => {
  it("engagement score", () => {
    expect(engagementScore(0.5, 4)).toBe(65);
    expect(engagementScore(1, null)).toBeNull();
  });
  it("response rate is safe with zero members", () => expect(responseRate(3, 0)).toBe(0));
  it("improvement wording is non-causal", () => {
    const m = measureImprovement(2.9, 3.8);
    expect(m.direction).toBe("improving");
    expect(m.label).not.toMatch(/because|caused/i);
  });
  it("ISO weeks", () => {
    expect(getIsoWeekId(new Date("2026-10-03T12:00:00Z"))).toBe("2026-W40");
    expect(getIsoWeekId(new Date("2026-01-01T00:00:00Z"))).toBe("2026-W01");
    expect(getIsoWeekId(new Date("2021-01-03T00:00:00Z"))).toBe("2020-W53");
    expect(getPreviousWeekId(new Date("2026-10-05T00:00:00Z"))).toBe("2026-W40");
  });
});

import { aggregateByWeek } from "@/lib/analytics/university";
import type { WeeklyAnalytics } from "@/types";

describe("university aggregate", () => {
  const mk = (clubId: string, weekId: string, sat: number | null, below = false): WeeklyAnalytics => ({
    id: `${clubId}_${weekId}`, clubId, weekId, responseCount: 6, eligibleMembers: 10, responseRate: 0.6,
    overallSatisfaction: sat, metrics: sat === null ? [] : [{ metricKey: "overall_satisfaction", label: "Overall", average: sat, responseCount: 6, distribution: {} }], trends: {}, belowThreshold: below, computedAt: 0,
  });
  it("weights by respondents/members and excludes sparse clubs entirely", () => {
    const res = aggregateByWeek([mk("a", "2026-W40", 4), mk("b", "2026-W40", 3), mk("c", "2026-W40", null, true)]);
    expect(res).toEqual([{ weekId: "2026-W40", clubs: 2, responses: 12, eligibleMembers: 20, avgSatisfaction: 3.5, avgResponseRate: 0.6 }]);
  });
});
