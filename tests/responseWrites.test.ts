import { describe, expect, it } from "vitest";
import { setRecommendationStatus, submitAssessmentResponse } from "@/lib/server/domain/responses";
import { FakeFirestore, asFirestore } from "./helpers/fakeFirestore";
import { recommendationStatusBody } from "@/lib/contracts/api";

const student = { uid: "u1", role: "student" as const, name: "S", email: "s@example.edu" };
const president = { uid: "pres", role: "president" as const, name: "P", email: "p@example.edu" };

function seed() {
  return new FakeFirestore()
    .seed("clubs/c1", { name: "C", status: "active", presidentId: "pres" })
    .seed("club_memberships/c1_u1", { clubId: "c1", userId: "u1", role: "member", status: "approved", requestedAt: 1 })
    .seed("assessments/a1", {
      clubId: "c1", weekId: "2027-W01", status: "open", createdAt: 1,
      questions: [
        { id: "q1", type: "rating", text: "Rate", metricKey: "overall", required: true },
        { id: "q2", type: "short_answer", text: "Why", required: false },
      ],
    });
}

describe("server-side assessment responses", () => {
  it("stores one validated account-linked response and rejects duplicates/invalid answers", async () => {
    const db = seed();
    await submitAssessmentResponse(asFirestore(db), { caller: student, assessmentId: "a1", answers: { q1: 5, q2: " good " }, now: 99 });
    expect(db.raw("assessment_responses/a1_u1")).toEqual({
      assessmentId: "a1", clubId: "c1", userId: "u1", answers: { q1: 5, q2: "good" }, submittedAt: 99,
    });
    await expect(
      submitAssessmentResponse(asFirestore(db), { caller: student, assessmentId: "a1", answers: { q1: 4 } }),
    ).rejects.toMatchObject({ status: 409 });

    const db2 = seed();
    await expect(
      submitAssessmentResponse(asFirestore(db2), { caller: student, assessmentId: "a1", answers: { q1: 99 } }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      submitAssessmentResponse(asFirestore(db2), { caller: { ...student, uid: "outsider" }, assessmentId: "a1", answers: { q1: 5 } }),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe("server-side recommendation status", () => {
  it("snapshots only privacy-visible completion values and clears them on reopen", async () => {
    const db = seed()
      .seed("recommendations/r1", {
        clubId: "c1", insightId: "i1", metricKey: "overall", problem: "p", evidence: "e",
        recommendation: "r", expectedGoal: "g", status: "in_progress", createdAt: 1, updatedAt: 1,
      })
      .seed("analytics/c1_w1", {
        clubId: "c1", weekId: "2027-W01", responseCount: 9, eligibleMembers: 10, responseRate: 0.9,
        overallSatisfaction: 4.5, belowThreshold: false, computedAt: 1, trends: {},
        metrics: [{ metricKey: "overall", label: "Overall", average: 4.5, responseCount: 9, distribution: {} }],
      })
      .seed("analytics/c1_w2", {
        clubId: "c1", weekId: "2027-W02", responseCount: 1, eligibleMembers: 10, responseRate: 0.1,
        overallSatisfaction: 1, belowThreshold: false, computedAt: 1, trends: {},
        metrics: [{ metricKey: "overall", label: "Overall", average: 1, responseCount: 1, distribution: {} }],
      });
    const completedAt = Date.UTC(2027, 0, 11); // Monday of 2027-W02
    await setRecommendationStatus(asFirestore(db), { caller: president, recommendationId: "r1", status: "completed", now: completedAt });
    expect(db.raw("recommendations/r1")).toMatchObject({
      status: "completed", completedAt, valueAtCompletion: 4.5,
      valueAtCompletionWeekId: "2027-W01", completedWeekId: "2027-W02",
    });
    await setRecommendationStatus(asFirestore(db), { caller: president, recommendationId: "r1", status: "in_progress", now: completedAt + 1000 });
    expect(db.raw("recommendations/r1")).not.toHaveProperty("valueAtCompletion");
    await expect(
      setRecommendationStatus(asFirestore(db), { caller: student as never, recommendationId: "r1", status: "dismissed" }),
    ).rejects.toMatchObject({ status: 403 });
    // Every change is audited with actor and from/to status.
    expect(db.all("audit_logs").map((a) => a.data)).toMatchObject([
      { action: "recommendation_status_changed", actorId: "pres", fromStatus: "in_progress", toStatus: "completed", valueAtCompletion: 4.5 },
      { action: "recommendation_status_changed", actorId: "pres", fromStatus: "completed", toStatus: "in_progress" },
    ]);
  });

  it("rejects invalid transitions and client-forged completion values", async () => {
    const db = seed().seed("recommendations/r1", {
      clubId: "c1", insightId: "i1", metricKey: "overall", problem: "p", evidence: "e",
      recommendation: "r", expectedGoal: "g", status: "dismissed", createdAt: 1, updatedAt: 1,
    });
    await expect(
      setRecommendationStatus(asFirestore(db), { caller: president, recommendationId: "r1", status: "completed" }),
    ).rejects.toMatchObject({ status: 409 });
    // Same-status is an idempotent no-op without an audit entry.
    await setRecommendationStatus(asFirestore(db), { caller: president, recommendationId: "r1", status: "dismissed" });
    expect(db.all("audit_logs")).toHaveLength(0);
    // The strict API schema has no field a client could use to forge values.
    expect(recommendationStatusBody.safeParse({
      recommendationId: "r1", status: "completed", valueAtCompletion: 5, baselineValue: 1,
    }).success).toBe(false);
  });
});
