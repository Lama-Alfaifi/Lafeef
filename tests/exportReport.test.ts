import { describe, expect, it } from "vitest";
import { buildClubReport, safeSheetName, type AnalyticsLike } from "@/utils/exportReport";
import type { MessageKey } from "@/lib/i18n/core";

const t = (k: MessageKey): string => String(k);

const week = (weekId: string, over: Partial<AnalyticsLike> = {}): AnalyticsLike => ({
  weekId, responseCount: 8, eligibleMembers: 10, responseRate: 0.8, overallSatisfaction: 4.2, belowThreshold: false,
  metrics: [{ metricKey: "overall_satisfaction", label: "Overall satisfaction", average: 4.2, responseCount: 8 }],
  trends: { overall_satisfaction: { change: 0.4, direction: "improving", previousWeekId: "2026-W38", gapWeeks: 2 } },
  computedAt: Date.UTC(2026, 9, 5),
  choiceResults: [{
    questionId: "q3", metricKey: "preferred_format", label: "Preferred format", responseCount: 8,
    options: [{ option: "Workshop", count: 8, percent: 100 }],
  }],
  ...over,
});

describe("buildClubReport", () => {
  const hidden = week("2026-W41", { responseCount: 2, responseRate: 0.2, overallSatisfaction: null, belowThreshold: true, metrics: [], trends: {} });
  const sheets = buildClubReport({ clubName: "Robotics", analytics: [week("2026-W40"), hidden], insights: [], recs: [] }, t);

  it("hides scores for weeks below the privacy minimum", () => {
    const weekly = sheets[1]!;
    expect(weekly.rows[1]![4]).toBe("xl.hidden");
    expect(weekly.rows[0]![4]).toBe(4.2);
  });

  it("contains metric rows only for weeks with enough responses", () => {
    const metrics = sheets[2]!;
    expect(metrics.rows).toHaveLength(1);
    expect(metrics.rows[0]![0]).toBe("2026-W40");
  });

  it("adds attendance to the summary only when it can be measured", () => {
    const withAtt = buildClubReport({ clubName: "x", analytics: [], insights: [], recs: [], attendance: { rate: 0.5, attended: 5, rsvps: 10 } }, t);
    const without = buildClubReport({ clubName: "x", analytics: [], insights: [], recs: [], attendance: { rate: null, attended: 0, rsvps: 0 } }, t);
    expect(withAtt[0]!.rows.some((r) => r[0] === "an.stat.attendance")).toBe(true);
    expect(without[0]!.rows.some((r) => r[0] === "an.stat.attendance")).toBe(false);
  });

  it("every row matches its sheet's column count", () => {
    for (const s of sheets) for (const r of s.rows) expect(r).toHaveLength(s.columns.length);
  });

  it("exports comparison week/gap, choice results and stale labelling", () => {
    expect(sheets[2]!.rows[0]).toEqual(["2026-W40", "Overall satisfaction", 4.2, 0.4, "status.improving", "2026-W38", 2]);
    const choices = sheets.find((sh) => sh.name === "xl.sheet.choices")!;
    expect(choices.rows).toEqual([["2026-W40", "Preferred format", "Workshop", 8, 1]]);
    const stale = buildClubReport(
      { clubName: "x", analytics: [week("2026-W40")], insights: [], recs: [], now: Date.UTC(2026, 10, 2) }, t,
    );
    expect(stale[0]!.rows.some((r) => r[0] === "xl.s.stale" && r[1] === "2026-W40")).toBe(true);
    expect(stale[0]!.rows.some((r) => r[0] === "xl.s.computedWeek")).toBe(true);
  });
});

describe("safeSheetName", () => {
  it("strips forbidden characters and caps at 31 characters", () => {
    expect(safeSheetName("a/b:c?d")).toBe("a b c d");
    expect(safeSheetName("x".repeat(40))).toHaveLength(31);
  });
});