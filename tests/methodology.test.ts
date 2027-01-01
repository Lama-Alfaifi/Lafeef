import { describe, expect, it } from "vitest";
import {
  computeChoiceResult, computeWeeklyAnalytics, overallFromMetrics, responseRate,
} from "@/lib/analytics";
import { aggregateByWeek } from "@/lib/analytics/university";
import { sanitizeAnalytics, suppressChoiceOptions } from "@/lib/privacy/policy";
import { analyticsFreshness, weekGap } from "@/utils/dates";
import type { AssessmentQuestion, MetricValue, WeeklyAnalytics } from "@/types";

const rating = (id: string, metricKey: string): AssessmentQuestion =>
  ({ id, type: "rating", text: id, metricKey, required: true });
const mc = (id: string, options: string[]): AssessmentQuestion =>
  ({ id, type: "multiple_choice", text: id, metricKey: "preferred_format", options, required: true });
const metric = (metricKey: string, average: number, responseCount: number): MetricValue =>
  ({ metricKey, label: metricKey, average, responseCount, distribution: {} });

describe("participation denominator", () => {
  it("is not clipped at 100% when joiners respond after opening", () => {
    expect(responseRate(12, 10)).toBe(1.2);
    expect(responseRate(5, 10)).toBe(0.5);
  });
  it("records the frozen denominator source in analytics", () => {
    const res = computeWeeklyAnalytics({
      clubId: "c", weekId: "2026-W40", questions: [rating("a", "overall_satisfaction")],
      responses: [5, 4, 4, 3, 5].map((a) => ({ answers: { a } })),
      eligibleMembers: 8, denominatorSource: "at_open", denominatorSnapshotAt: 123, minResponses: 5,
    });
    expect(res).toMatchObject({
      eligibleMembers: 8, responseRate: 0.625, denominatorSource: "at_open",
      denominatorSnapshotAt: 123, methodologyVersion: 2,
    });
  });
});

describe("trend gaps", () => {
  it("compares each metric to its newest visible prior week and labels the gap", () => {
    const res = computeWeeklyAnalytics({
      clubId: "c", weekId: "2026-W44",
      questions: [rating("a", "engagement"), rating("b", "overall_satisfaction")],
      responses: Array.from({ length: 6 }, () => ({ answers: { a: 4, b: 4 } })),
      eligibleMembers: 10, minResponses: 5,
      previousWeeks: [
        { weekId: "2026-W40", metrics: [metric("engagement", 3, 6), metric("overall_satisfaction", 3.5, 6)] },
        // Sparse engagement here must not become the comparison side.
        { weekId: "2026-W43", metrics: [metric("engagement", 1, 2), metric("overall_satisfaction", 3.8, 6)] },
      ],
    });
    expect(res.trends.engagement).toEqual({
      change: 1, direction: "improving", previousWeekId: "2026-W40", gapWeeks: 4,
    });
    expect(res.trends.overall_satisfaction).toMatchObject({ previousWeekId: "2026-W43", gapWeeks: 1 });
  });
  it("drops legacy trends whose comparison week is unknown", () => {
    const stored = {
      id: "c_2026-W40", clubId: "c", weekId: "2026-W40", responseCount: 6, eligibleMembers: 10,
      responseRate: 0.6, overallSatisfaction: 4, belowThreshold: false, computedAt: 0,
      metrics: [metric("engagement", 4, 6)],
      trends: { engagement: { change: 0.5, direction: "improving" } },
    } as unknown as WeeklyAnalytics;
    expect(sanitizeAnalytics(stored, 5).trends).toEqual({});
  });
  it("computes week gaps across year boundaries", () => {
    expect(weekGap("2026-W53", "2027-W01")).toBe(1);
    expect(weekGap("2026-W40", "2026-W44")).toBe(4);
    expect(weekGap("bad", "2026-W44")).toBeNull();
  });
});

describe("multiple-choice results", () => {
  it("suppresses sparse options into a bucket that cannot be differenced out", () => {
    // 9 / 1 split: publishing 90% would reveal the single respondent.
    const rows = suppressChoiceOptions(
      [{ option: "workshop", count: 9 }, { option: "lecture", count: 1 }], 10, 5,
    );
    expect(rows).toBeNull();
  });
  it("publishes options that meet the threshold and buckets the rest", () => {
    const question = mc("c", ["workshop", "lecture", "trip"]);
    const answers = [
      ...Array.from({ length: 8 }, () => ({ answers: { c: "workshop" } })),
      ...Array.from({ length: 6 }, () => ({ answers: { c: "lecture" } })),
      ...Array.from({ length: 2 }, () => ({ answers: { c: "trip" } })),
    ];
    const result = computeChoiceResult(question, answers, 5)!;
    // trip (2) merges with the smallest visible option (lecture, 6).
    expect(result.responseCount).toBe(16);
    expect(result.options).toEqual([
      { option: "workshop", count: 8, percent: 50 },
      { option: null, count: 8, percent: 50, suppressedOptions: 2 },
    ]);
  });
  it("hides the whole question below the threshold and includes it in analytics", () => {
    const questions = [rating("a", "overall_satisfaction"), mc("c", ["x", "y"])];
    const few = computeWeeklyAnalytics({
      clubId: "c", weekId: "2026-W40", questions,
      responses: Array.from({ length: 4 }, () => ({ answers: { a: 5, c: "x" } })),
      eligibleMembers: 10, minResponses: 5,
    });
    expect(few.choiceResults).toEqual([]);
    expect(few.belowThreshold).toBe(true);
    const many = computeWeeklyAnalytics({
      clubId: "c", weekId: "2026-W40", questions,
      responses: [
        ...Array.from({ length: 6 }, () => ({ answers: { a: 5, c: "x" } })),
        ...Array.from({ length: 6 }, () => ({ answers: { a: 4, c: "y" } })),
      ],
      eligibleMembers: 20, minResponses: 5,
    });
    expect(many.choiceResults).toHaveLength(1);
    expect(many.choiceResults![0]!.options.map((o) => o.percent)).toEqual([50, 50]);
  });
  it("re-suppresses stored choice results when the threshold rises", () => {
    const stored: WeeklyAnalytics = {
      id: "c_2026-W40", clubId: "c", weekId: "2026-W40", responseCount: 12, eligibleMembers: 20,
      responseRate: 0.6, overallSatisfaction: null, belowThreshold: false, computedAt: 0,
      metrics: [], trends: {},
      choiceResults: [{
        questionId: "c", label: "Format", responseCount: 12,
        options: [
          { option: "x", count: 6, percent: 50 },
          { option: "y", count: 6, percent: 50 },
        ],
      }],
    };
    const safe = sanitizeAnalytics(stored, 7);
    expect(safe.choiceResults).toEqual([]);
    expect(safe.belowThreshold).toBe(true);
  });
});

describe("weighted aggregates", () => {
  it("weights the overall fallback by per-metric response counts", () => {
    expect(overallFromMetrics([metric("a", 5, 5), metric("b", 3, 15)]))
      .toEqual({ value: 3.5, responseCount: 20 });
    expect(overallFromMetrics([metric("overall_satisfaction", 4.2, 9), metric("b", 3, 15)]))
      .toEqual({ value: 4.2, responseCount: 9 });
  });
  it("weights university satisfaction by respondents and participation by members", () => {
    const mk = (clubId: string, sat: number, overallCount: number, responses: number, eligible: number): WeeklyAnalytics => ({
      id: `${clubId}_2026-W40`, clubId, weekId: "2026-W40", responseCount: responses,
      eligibleMembers: eligible, responseRate: responses / eligible, overallSatisfaction: sat,
      overallResponseCount: overallCount,
      metrics: [metric("overall_satisfaction", sat, overallCount)],
      trends: {}, belowThreshold: false, computedAt: 0,
    });
    // Simple club average would be 3.5; respondent-weighted is 3.75.
    const [week] = aggregateByWeek([mk("big", 4, 30, 30, 40), mk("small", 3, 10, 10, 40)]);
    expect(week).toMatchObject({ clubs: 2, responses: 40, eligibleMembers: 80, avgSatisfaction: 3.75, avgResponseRate: 0.5 });
  });
  it("a sparse club cannot be recovered from university totals", () => {
    const visible: WeeklyAnalytics = {
      id: "a_2026-W40", clubId: "a", weekId: "2026-W40", responseCount: 10, eligibleMembers: 20,
      responseRate: 0.5, overallSatisfaction: 4, overallResponseCount: 10,
      metrics: [metric("overall_satisfaction", 4, 10)], trends: {}, belowThreshold: false, computedAt: 0,
    };
    const sparse: WeeklyAnalytics = {
      ...visible, id: "b_2026-W40", clubId: "b", responseCount: 2, eligibleMembers: 3,
      responseRate: 0.6667, overallSatisfaction: null, overallResponseCount: 0,
      metrics: [], belowThreshold: true,
    };
    expect(aggregateByWeek([visible, sparse])).toEqual(aggregateByWeek([visible]));
  });
});

describe("analytics freshness", () => {
  it("labels weeks older than the last completed week as stale", () => {
    const now = new Date("2026-10-12T12:00:00Z"); // Monday of 2026-W42
    expect(analyticsFreshness("2026-W42", now)).toMatchObject({ weeksBehind: 0, stale: false });
    expect(analyticsFreshness("2026-W41", now)).toMatchObject({ weeksBehind: 1, stale: false });
    expect(analyticsFreshness("2026-W40", now)).toMatchObject({ weeksBehind: 2, stale: true });
  });
});
