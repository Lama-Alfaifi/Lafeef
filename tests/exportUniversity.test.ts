import { describe, expect, it } from "vitest";
import type { MessageKey } from "@/lib/i18n/core";
import { buildUniversityReport, commonAreas, type UniAnalyticsLike } from "@/utils/exportUniversity";

const t = (k: MessageKey): string => String(k);

const a = (clubId: string, over: Partial<UniAnalyticsLike> = {}): UniAnalyticsLike => ({
  clubId, weekId: "2026-W40", responseCount: 8, eligibleMembers: 10, responseRate: 0.8, overallSatisfaction: 4.1, belowThreshold: false,
  metrics: [{ metricKey: "overall_satisfaction", label: "Overall", average: 4.1, responseCount: 8 }, { metricKey: "events", label: "Events", average: 3.1, responseCount: 8 }], trends: {}, ...over,
});

describe("buildUniversityReport", () => {
  const clubs = [{ id: "1", name: "Robotics", status: "active" }, { id: "2", name: "Art", status: "inactive" }];
  const latest = new Map([["1", a("1")], ["2", a("2", { belowThreshold: true, overallSatisfaction: null })]]);
  const sheets = buildUniversityReport({ clubs, analytics: [...latest.values()], latest, weeks: [], insights: [], recs: [{ status: "completed" }, { status: "not_started" }] }, t);

  it("hides satisfaction for clubs below the privacy minimum", () => {
    expect(sheets[1]!.rows[0]![4]).toBe(4.1);
    expect(sheets[1]!.rows[1]![4]).toBe("xl.hidden");
  });

  it("computes recommendation follow-through from the statuses", () => {
    const rows = sheets[0]!.rows;
    expect(rows.find((r) => r[0] === "ar.stat.acted")![1]).toBe("50%");
    expect(rows.find((r) => r[0] === "ar.stat.completed")![1]).toBe("50%");
  });

  it("every row matches its sheet's column count", () => {
    for (const s of sheets) for (const r of s.rows) expect(r).toHaveLength(s.columns.length);
  });
});

describe("commonAreas", () => {
  it("counts each club once per area and sorts by clubs affected", () => {
    const insights = [
      { kind: "area_for_improvement", title: "x", clubId: "1", supportingMetrics: [{ metricKey: "events" }] },
      { kind: "area_for_improvement", title: "y", clubId: "1", supportingMetrics: [{ metricKey: "events" }] },
      { kind: "area_for_improvement", title: "z", clubId: "2", supportingMetrics: [{ metricKey: "events" }] },
      { kind: "strength", title: "s", clubId: "3", supportingMetrics: [{ metricKey: "events" }] },
    ];
    expect(commonAreas([a("1")], insights)).toEqual([{ name: "Events", clubs: 2 }]);
  });
});