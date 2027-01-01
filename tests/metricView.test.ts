import { describe, expect, it } from "vitest";
import { clubComparison, extremes, metricCards, ratingDistribution, weeklySeries } from "@/utils/metricView";
import type { Club, MetricValue, WeeklyAnalytics } from "@/types";

const metric = (metricKey: string, average: number, distribution: Record<string, number> = {}): MetricValue => ({ metricKey, label: metricKey, average, responseCount: 10, distribution });
const week = (weekId: string, over: Partial<WeeklyAnalytics> = {}): WeeklyAnalytics => ({
  id: `c_${weekId}`, clubId: "c", weekId, responseCount: 6, eligibleMembers: 12, responseRate: 0.5, overallSatisfaction: 4,
  metrics: over.overallSatisfaction === null ? [] : [metric("overall_satisfaction", over.overallSatisfaction ?? 4)], trends: {}, belowThreshold: false, computedAt: 0, ...over,
});

describe("metric view-models", () => {
  it("derives the previous value from the stored change", () => {
    const cards = metricCards({
      weekId: "2026-W42",
      metrics: [metric("a", 4.2), metric("b", 3.1)],
      trends: { a: { change: 0.4, direction: "improving", previousWeekId: "2026-W40", gapWeeks: 2 } },
    });
    expect(cards[0]).toMatchObject({ metricKey: "a", current: 4.2, previous: 3.8, change: 0.4, direction: "improving", previousWeekId: "2026-W40", gapWeeks: 2 });
    expect(cards[1]).toMatchObject({ metricKey: "b", previous: null, change: null, direction: null });
  });
  it("finds the strongest and weakest metric, and does not repeat a lone metric", () => {
    const cards = metricCards({ metrics: [metric("x", 3.5), metric("y", 4.6), metric("z", 2.9)], trends: {} });
    const e = extremes(cards);
    expect(e.strongest?.metricKey).toBe("y");
    expect(e.weakest?.metricKey).toBe("z");
    expect(extremes(cards.slice(0, 1))).toMatchObject({ weakest: null });
    expect(extremes([])).toEqual({ strongest: null, weakest: null });
  });
  it("turns a stored distribution into counts and percentages", () => {
    const rows = ratingDistribution(metric("a", 4, { "1": 0, "2": 1, "3": 1, "4": 4, "5": 4 }));
    expect(rows.map((r) => r.count)).toEqual([0, 1, 1, 4, 4]);
    expect(rows[3]).toEqual({ rating: 4, count: 4, percent: 40 });
    expect(ratingDistribution(metric("a", 0)).every((r) => r.percent === 0)).toBe(true);
  });
  it("builds a chronological series and hides satisfaction below the privacy minimum", () => {
    const series = weeklySeries([week("2026-W41"), week("2026-W40", { belowThreshold: true, overallSatisfaction: null, responseRate: 0.25 })]);
    expect(series).toEqual([
      { week: "2026-W40", participation: 25, satisfaction: null },
      { week: "2026-W41", participation: 50, satisfaction: 4 },
    ]);
  });
  it("compares clubs by visible latest satisfaction, optionally per category", () => {
    const club = (id: string, name: string, categoryId: string): Club => ({
      id, name, categoryId, description: "", mission: "", goals: [], contact: {}, socialLinks: [], status: "active", presidentId: null, createdAt: 0, updatedAt: 0,
    });
    const clubs = [club("1", "Robotics", "t"), club("2", "Chess", "g"), club("3", "Art", "g"), club("4", "Hidden", "t")];
    const latest = new Map([
      ["1", week("w", { clubId: "1", overallSatisfaction: 4.5 })],
      ["2", week("w", { clubId: "2", overallSatisfaction: 3.9 })],
      ["3", week("w", { clubId: "3", overallSatisfaction: 4.1 })],
      ["4", week("w", { clubId: "4", overallSatisfaction: null })],
    ]);
    expect(clubComparison(clubs, latest).map((r) => r.name)).toEqual(["Robotics", "Art", "Chess"]);
    expect(clubComparison(clubs, latest, "g").map((r) => r.name)).toEqual(["Art", "Chess"]);
  });
});