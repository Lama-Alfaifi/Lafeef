import { describe, expect, it } from "vitest";
import { auditData, auditSummary } from "../scripts/lib/data-audit.mjs";

const NOW = Date.UTC(2026, 9, 12);
const doc = (id: string, data: Record<string, unknown>) => ({ id, data });

const collections = {
  clubs: [
    doc("c1", { presidentId: "u1", status: "active" }),
    doc("c2", { presidentId: "u1", status: "active" }),
    doc("c3", { presidentId: "u2", status: "active" }),
  ],
  users: [doc("u1", { role: "president" }), doc("u2", { role: "student" })],
  president_assignments: [
    doc("a1", { clubId: "c3", userId: "u3", status: "pending", createdAt: NOW - 8 * 86_400_000 }),
    doc("a2", { clubId: "c3", userId: "u4", status: "pending", createdAt: NOW }),
  ],
  assessments: [
    doc("c1_2026-W40", { clubId: "c1", weekId: "2026-W40", status: "closed" }),
    doc("legacy1", { clubId: "c1", weekId: "2026-W40", status: "closed" }),
    doc("c3_2026-W41", {
      clubId: "c3", weekId: "2026-W41", status: "open", eligibleMembersSnapshot: 9,
    }),
  ],
  analytics: [
    doc("c1_2026-W40", {
      clubId: "c1", weekId: "2026-W40", eligibleMembers: 14,
      trends: { engagement: { change: 0.5, direction: "improving" } },
    }),
  ],
  event_attendance: [
    doc("e1_u1", { eventId: "e1", userId: "u1" }),
    doc("e1_u2", { eventId: "e1", userId: "u2", hoursAwarded: 2 }),
    doc("gone_u1", { eventId: "gone", userId: "u1" }),
  ],
  events: [doc("e1", { hours: 2.5 })],
  club_memberships: [
    doc("c1_u1", { clubId: "c1", userId: "u1", status: "approved" }),
    doc("c1_u2", { clubId: "c1", userId: "u2", status: "approved" }),
  ],
  recommendations: [
    doc("r1", { clubId: "c1", metricKey: "engagement", status: "in_progress" }),
    doc("r2", {
      clubId: "c1", metricKey: "engagement", status: "in_progress",
      measurementWeekId: "2026-W42", measurementDeadlineWeekId: "2026-W44",
    }),
  ],
};

describe("data-integrity audit", () => {
  const report = auditData(collections, NOW);

  it("reports duplicate presidencies and role mismatches without auto-fixing them", () => {
    expect(report.findings.duplicatePresidencies).toEqual([{ userId: "u1", clubIds: ["c1", "c2"] }]);
    expect(report.findings.presidentRoleMismatches).toEqual([
      { clubId: "c3", userId: "u2", role: "student" },
    ]);
    expect(report.safeActions.some((a) => a.collection === "clubs")).toBe(false);
  });

  it("expires only stale nominations", () => {
    expect(report.findings.staleNominations.map((n) => n.id)).toEqual(["a1"]);
    expect(report.safeActions).toContainEqual(expect.objectContaining({
      type: "expire_nomination", id: "a1",
    }));
  });

  it("reports duplicate weekly assessments for human merge", () => {
    expect(report.findings.duplicateWeeklyAssessments).toEqual([
      { clubId: "c1", weekId: "2026-W40", ids: ["c1_2026-W40", "legacy1"] },
    ]);
  });

  it("backfills legacy hours only when the event still exists", () => {
    expect(report.findings.legacyAttendanceHours).toEqual([
      { id: "e1_u1", eventId: "e1", proposedHours: 2.5 },
      { id: "gone_u1", eventId: "gone", proposedHours: null },
    ]);
    expect(report.safeActions.filter((a) => a.type === "backfill_attendance_hours"))
      .toHaveLength(1);
  });

  it("freezes legacy denominators from stored analytics when available", () => {
    expect(report.findings.denominatorIssues).toEqual([
      expect.objectContaining({ id: "c1_2026-W40", proposedSnapshot: 14, source: "legacy_analytics" }),
      expect.objectContaining({ id: "legacy1", proposedSnapshot: 14, source: "legacy_analytics" }),
    ]);
  });

  it("flags legacy analytics and recommendations without a measurement window", () => {
    expect(report.findings.legacyAnalytics[0]).toMatchObject({
      id: "c1_2026-W40",
      issues: expect.arrayContaining([
        "missing_choice_results", "missing_denominator_source",
        "pre_methodology_v2", "trend_without_comparison_week",
      ]),
    });
    expect(report.findings.recommendationsMissingWindow.map((r) => r.id)).toEqual(["r1"]);
    expect(auditSummary(report).duplicatePresidencies).toBe(1);
  });

  it("is idempotent: applying safe actions clears them on re-audit", () => {
    const next = structuredClone(collections) as typeof collections;
    for (const action of report.safeActions) {
      const rows = next[action.collection as keyof typeof next];
      const row = rows.find((r) => r.id === action.id)!;
      Object.assign(row.data, action.patch);
    }
    const again = auditData(next, NOW);
    expect(again.safeActions).toEqual([]);
    expect(again.findings.staleNominations).toEqual([]);
    expect(again.findings.denominatorIssues).toEqual([]);
  });
});
