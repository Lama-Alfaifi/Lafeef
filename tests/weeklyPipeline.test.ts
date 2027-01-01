import { describe, expect, it, vi } from "vitest";
import { closeAssessment, generateAssessmentForClub, runAnalysisForClub } from "@/lib/server/pipeline";
import { assertCanCloseWeek, isValidIsoWeekId } from "@/lib/server/domain/weekly";
import { FakeFirestore, asFirestore } from "./helpers/fakeFirestore";

const NOW = Date.UTC(2026, 9, 5, 12); // Monday of 2026-W41; previous week W40
const questions = [
  { id: "q1", type: "rating", text: "Overall satisfaction?", metricKey: "overall_satisfaction", required: true },
  { id: "q2", type: "short_answer", text: "Anything else?", required: false },
];

function seedClub(fake: FakeFirestore) {
  fake.seed("clubs/club1", {
    name: "Robotics", categoryId: "cat1", description: "Robots", mission: "Build", goals: [],
    contact: {}, socialLinks: [], status: "active", presidentId: "pres1", createdAt: 0, updatedAt: 0, language: "en",
  });
  fake.seed("categories/cat1", { name: "Tech", createdAt: 0 });
  for (let i = 1; i <= 6; i++) {
    fake.seed(`users/u${i}`, { uid: `u${i}`, name: `Student ${i}`, email: `u${i}@example.edu`, interests: [], role: "student", createdAt: 0 });
    fake.seed(`club_memberships/club1_u${i}`, { clubId: "club1", userId: `u${i}`, role: "member", status: "approved", requestedAt: 0 });
  }
  return fake;
}

const reason = "New club topic with no earlier metric.";
const generated = {
  questions: [
    { type: "rating", text: "Overall satisfaction?", metricKey: "overall_satisfaction", newMetricReason: reason, required: true },
    { type: "rating", text: "Hands on activities?", metricKey: "hands_on", newMetricReason: reason, required: true },
    { type: "rating", text: "Communication quality?", metricKey: "communication", newMetricReason: reason, required: true },
    { type: "rating", text: "Meeting organization?", metricKey: "organization", newMetricReason: reason, required: true },
    { type: "multiple_choice", text: "Which format helped most?", metricKey: "preferred_format", newMetricReason: reason, options: ["Workshop", "Lecture"], required: true },
    { type: "short_answer", text: "Anything else?", required: false },
  ],
};

const analysis = {
  executive_summary: "Members are broadly satisfied this week.",
  strengths: [{ title: "Satisfaction is high", description: "Overall satisfaction is strong.", metricKeys: ["overall_satisfaction"], evidenceType: "low_score" }],
  areas_for_improvement: [],
  feedback_themes: [{ theme: "More time", sentiment: "mixed", mentions: 2 }],
  recommendations: [],
};

describe("weekly operation idempotency", () => {
  it("concurrent generation creates one deterministic assessment and one notification per member", async () => {
    const fake = seedClub(new FakeFirestore());
    let calls = 0;
    const generateStructured = vi.fn(async () => {
      calls++;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return generated;
    }) as never;
    const deps = { db: asFirestore(fake), now: () => NOW, generateStructured };
    const results = await Promise.all([
      generateAssessmentForClub("club1", deps),
      generateAssessmentForClub("club1", deps),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(["created", "in_progress"]);
    expect(calls).toBe(1);
    expect(fake.all("assessments").map((a) => a.id)).toEqual(["club1_2026-W41"]);
    expect(fake.raw("assessments/club1_2026-W41")).toMatchObject({
      eligibleMembersSnapshot: 6, eligibleSnapshotSource: "at_open",
    });
    expect(fake.all("notifications")).toHaveLength(6);
    await expect(generateAssessmentForClub("club1", deps)).resolves.toEqual({ status: "exists", id: "club1_2026-W41" });
    expect(calls).toBe(1);
    expect(fake.all("notifications")).toHaveLength(6);
  });

  it("failed generation enters cooldown instead of immediately recalling AI", async () => {
    const fake = seedClub(new FakeFirestore());
    const generateStructured = vi.fn(async () => { throw new Error("ai down"); }) as never;
    const deps = { db: asFirestore(fake), now: () => NOW, generateStructured };
    await expect(generateAssessmentForClub("club1", deps)).rejects.toThrow("ai down");
    await expect(generateAssessmentForClub("club1", deps)).resolves.toMatchObject({ status: "cooldown" });
    expect(generateStructured).toHaveBeenCalledTimes(1);
  });

  it("concurrent analysis completes once; rerun uses completion marker even without duplicate AI", async () => {
    const fake = seedClub(new FakeFirestore());
    fake.seed("assessments/club1_2026-W40", { clubId: "club1", weekId: "2026-W40", status: "closed", createdAt: 0, questions });
    for (let i = 1; i <= 6; i++) {
      fake.seed(`assessment_responses/club1_2026-W40_u${i}`, {
        assessmentId: "club1_2026-W40", clubId: "club1", userId: `u${i}`,
        answers: { q1: 5, q2: i <= 2 ? "more time please" : "great session" }, submittedAt: 0,
      });
    }
    let calls = 0;
    const generateStructured = vi.fn(async () => {
      calls++;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return analysis;
    }) as never;
    const deps = { db: asFirestore(fake), now: () => NOW, minResponses: 5, generateStructured };
    const results = await Promise.all([
      runAnalysisForClub("club1", "2026-W40", deps),
      runAnalysisForClub("club1", "2026-W40", deps),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(["done", "in_progress"]);
    expect(calls).toBe(1);
    expect(fake.all("insights")).toHaveLength(1);
    expect(fake.raw("weekly_operations/club1_2026-W40")).toMatchObject({ analysisStatus: "completed", analysisOutcome: "done" });
    await expect(runAnalysisForClub("club1", "2026-W40", deps)).resolves.toEqual({ status: "already_analyzed" });
    expect(calls).toBe(1);
    expect(fake.all("notifications").filter((n) => n.data.type === "report_ready")).toHaveLength(1);
  });

  it("below-threshold closed week records completion independent of insights", async () => {
    const fake = seedClub(new FakeFirestore());
    fake.seed("assessments/a1", { clubId: "club1", weekId: "2026-W40", status: "closed", createdAt: 0, questions });
    fake.seed("assessment_responses/a1_u1", { assessmentId: "a1", clubId: "club1", userId: "u1", answers: { q1: 5 }, submittedAt: 0 });
    const generateStructured = vi.fn(async () => analysis) as never;
    const deps = { db: asFirestore(fake), now: () => NOW, minResponses: 5, generateStructured };
    await expect(runAnalysisForClub("club1", "2026-W40", deps)).resolves.toEqual({ status: "below_threshold", responseCount: 1, required: 5 });
    await expect(runAnalysisForClub("club1", "2026-W40", deps)).resolves.toEqual({ status: "below_threshold", responseCount: 1, required: 5 });
    expect(generateStructured).not.toHaveBeenCalled();
    expect(fake.raw("weekly_operations/club1_2026-W40")).toMatchObject({ analysisStatus: "completed", analysisOutcome: "below_threshold" });
  });

  it("only an admin with a reason can close the current/future week early", async () => {
    expect(isValidIsoWeekId("2026-W99")).toBe(false);
    expect(isValidIsoWeekId("2021-W53")).toBe(false);
    expect(() => assertCanCloseWeek({ weekId: "2026-W41", currentWeekId: "2026-W41", actorRole: "president" })).toThrow(/admin with a reason/);
    expect(() => assertCanCloseWeek({ weekId: "2026-W42", currentWeekId: "2026-W41", actorRole: "admin" })).toThrow(/admin with a reason/);
    expect(() => assertCanCloseWeek({ weekId: "2026-W41", currentWeekId: "2026-W41", actorRole: "admin", reason: "campus closure" })).not.toThrow();

    const fake = seedClub(new FakeFirestore());
    fake.seed("assessments/a1", { clubId: "club1", weekId: "2026-W41", status: "open", createdAt: 0, questions });
    await expect(closeAssessment("club1", "2026-W41", {
      actorRole: "president", actorId: "pres1", deps: { db: asFirestore(fake), now: () => NOW },
    })).rejects.toThrow(/admin with a reason/);
    await expect(closeAssessment("club1", "2026-W41", {
      actorRole: "admin", actorId: "admin1", reason: "campus closure", deps: { db: asFirestore(fake), now: () => NOW },
    })).resolves.toBe(true);
    expect(fake.raw("assessments/a1")?.status).toBe("closed");
    expect(fake.raw("weekly_operations/club1_2026-W41")).toMatchObject({ closeReason: "campus closure", closedBy: "admin1" });
  });
});

describe("Phase 4 methodology in the pipeline", () => {
  it("uses the at-open denominator snapshot, stores choice results, freezes rec windows", async () => {
    const fake = seedClub(new FakeFirestore());
    const qs = [
      { id: "q1", type: "rating", text: "Overall satisfaction?", metricKey: "overall_satisfaction", required: true },
      { id: "q2", type: "rating", text: "Engagement?", metricKey: "engagement", required: true },
      { id: "q3", type: "multiple_choice", text: "Preferred format?", metricKey: "preferred_format", options: ["Workshop", "Lecture"], required: true },
    ];
    fake.seed("assessments/club1_2026-W40", {
      clubId: "club1", weekId: "2026-W40", status: "closed", createdAt: 0, questions: qs,
      eligibleMembersSnapshot: 20, eligibleSnapshotAt: 0, eligibleSnapshotSource: "at_open",
    });
    for (let i = 1; i <= 12; i++) {
      fake.seed(`assessment_responses/club1_2026-W40_u${i}`, {
        assessmentId: "club1_2026-W40", clubId: "club1", userId: `u${i}`,
        answers: { q1: 4, q2: 2, q3: i <= 6 ? "Workshop" : "Lecture" }, submittedAt: 0,
      });
    }
    const out = {
      executive_summary: "Engagement averaged 2 out of 5 this week.",
      strengths: [],
      areas_for_improvement: [{ title: "Engagement is low", description: "Engagement averaged 2 out of 5.", metricKeys: ["engagement"], evidenceType: "low_score" }],
      feedback_themes: [],
      recommendations: [{
        improvementIndex: 0, problem: "Engagement is the weakest area.",
        evidence: "Engagement averaged 2 out of 5 across 12 responses.",
        recommendation: "Run a 15 minute hands-on activity at the start of each meeting.",
        expectedGoal: "Raise engagement from 2 to at least 2.5 within two weeks.",
      }],
    };
    const generateStructured = vi.fn(async () => out) as never;
    const deps = { db: asFirestore(fake), now: () => NOW, minResponses: 5, generateStructured };
    await expect(runAnalysisForClub("club1", "2026-W40", deps)).resolves.toMatchObject({ status: "done", recommendations: 1 });
    const analytics = fake.raw("analytics/club1_2026-W40")!;
    // 6 approved members now, but denominator froze at 20 when the assessment opened.
    expect(analytics).toMatchObject({ eligibleMembers: 20, responseRate: 0.6, denominatorSource: "at_open" });
    expect(analytics.choiceResults).toMatchObject([
      { metricKey: "preferred_format", responseCount: 12, options: [{ option: "Lecture", count: 6 }, { option: "Workshop", count: 6 }] },
    ]);
    const rec = fake.all("recommendations")[0]!.data;
    expect(rec).toMatchObject({
      baselineValue: 2, baselineWeekId: "2026-W40", targetValue: 2.3,
      measurementWeekId: "2026-W42", measurementDeadlineWeekId: "2026-W44",
      measurementStatus: "pending",
    });
  });

  it("freezes a legacy denominator once and labels it an estimate", async () => {
    const fake = seedClub(new FakeFirestore());
    fake.seed("assessments/a1", { clubId: "club1", weekId: "2026-W40", status: "closed", createdAt: 0, questions });
    fake.seed("assessment_responses/a1_u1", {
      assessmentId: "a1", clubId: "club1", userId: "u1", answers: { q1: 5 }, submittedAt: 0,
    });
    const generateStructured = vi.fn(async () => analysis) as never;
    const deps = { db: asFirestore(fake), now: () => NOW, minResponses: 5, generateStructured };
    await runAnalysisForClub("club1", "2026-W40", deps);
    expect(fake.raw("assessments/a1")).toMatchObject({
      eligibleMembersSnapshot: 6, eligibleSnapshotSource: "legacy_analysis_estimate",
    });
    expect(fake.raw("analytics/club1_2026-W40")).toMatchObject({
      eligibleMembers: 6, denominatorSource: "legacy_analysis_estimate",
    });
  });
});
