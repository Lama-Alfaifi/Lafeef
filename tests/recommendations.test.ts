import { describe, expect, it } from "vitest";
import { filterRecommendations, improvementFor, improvementSummary, recommendationCounts } from "@/utils/recommendations";
import type { Recommendation, WeeklyAnalytics } from "@/types";

const rec = (id: string, over: Partial<Recommendation> = {}): Recommendation => ({
  id, clubId: "c", insightId: "i", problem: "p", evidence: "e", recommendation: "r", expectedGoal: "g",
  status: "not_started", createdAt: 1, updatedAt: 1, ...over,
});
const week = (weekId: string, average: number | null, over: Partial<WeeklyAnalytics> = {}): WeeklyAnalytics => ({
  id: `c_${weekId}`, clubId: "c", weekId, responseCount: 8, eligibleMembers: 10, responseRate: 0.8, overallSatisfaction: 4, trends: {}, belowThreshold: false, computedAt: 0,
  metrics: average === null ? [] : [{ metricKey: "m", label: "m", average, responseCount: 8, distribution: {} }],
  ...over,
});
// Created in 2026-W10: baseline frozen then, measurement window W12..W14.
const done = (id: string, base: number): Recommendation => rec(id, {
  status: "completed", metricKey: "m", baselineValue: base, baselineWeekId: "2026-W10",
  targetValue: Math.min(5, base + 0.3), measurementWeekId: "2026-W12",
  measurementDeadlineWeekId: "2026-W14", measurementStatus: "pending",
  valueAtCompletion: base, completedWeekId: "2026-W10", createdAt: Date.UTC(2026, 2, 2),
});

describe("recommendation lists", () => {
  const recs = [rec("a", { createdAt: 1 }), rec("b", { status: "in_progress", createdAt: 3 }), rec("c", { status: "completed", createdAt: 2 }), rec("d", { status: "dismissed", createdAt: 4 })];
  it("counts every status and the open group", () => {
    expect(recommendationCounts(recs)).toEqual({ open: 2, not_started: 1, in_progress: 1, completed: 1, dismissed: 1, all: 4 });
  });
  it("filters and sorts newest first", () => {
    expect(filterRecommendations(recs, "open").map((r) => r.id)).toEqual(["b", "a"]);
    expect(filterRecommendations(recs, "completed").map((r) => r.id)).toEqual(["c"]);
    expect(filterRecommendations(recs, "all").map((r) => r.id)).toEqual(["d", "b", "c", "a"]);
  });
});

describe("before/after measurement", () => {
  it("is not applicable until a recommendation is completed with a stored baseline", () => {
    expect(improvementFor(rec("a"), [])).toEqual({ kind: "not_applicable" });
    expect(improvementFor(rec("a", { status: "completed" }), [])).toEqual({ kind: "not_applicable" });
  });
  it("waits when no later week has a visible value", () => {
    expect(improvementFor(done("a", 3), [week("2026-W10", 3), week("2026-W12", 4, { belowThreshold: true })]))
      .toMatchObject({ kind: "waiting", valueAtCompletion: 3, measurementWeekId: "2026-W12", deadlineWeekId: "2026-W14" });
  });
  it("measures at the first visible week inside the frozen window, never later", () => {
    const r = improvementFor(done("a", 3), [week("2026-W20", 4.9), week("2026-W13", 3.9), week("2026-W12", 3.8), week("2026-W11", 3.2), week("2026-W10", 3)]);
    expect(r).toMatchObject({ kind: "measured", baseline: 3, current: 3.8, change: 0.8, direction: "improving", weekId: "2026-W12" });
    if (r.kind === "measured") {
      expect(r.label).toBe("Score increased after the recommendation was implemented");
      expect(r.label.toLowerCase()).not.toMatch(/because|caused|due to|thanks to/);
    }
  });
  it("treats changes under 0.3 as stable", () => {
    const r = improvementFor(done("a", 3), [week("2026-W12", 3.2)]);
    expect(r).toMatchObject({ kind: "measured", direction: "stable" });
  });
  it("summarises measured outcomes", () => {
    const analytics = [week("2026-W12", 4)];
    const s = improvementSummary([done("a", 3), done("b", 4), done("c", 4.8), rec("d")], analytics);
    expect(s).toEqual({ measured: 3, increased: 1, stable: 1, decreased: 1, waiting: 0 });
    expect(improvementSummary([done("a", 3)], [week("2026-W10", 3)])).toMatchObject({ measured: 0, waiting: 1 });
    // Past the deadline with no visible in-window week: expired, not waiting forever.
    expect(improvementFor(done("a", 3), [week("2026-W15", 4)]))
      .toEqual({ kind: "expired", baseline: 3, deadlineWeekId: "2026-W14" });
  });
});