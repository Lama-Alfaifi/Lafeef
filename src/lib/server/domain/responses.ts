import "server-only";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import type {
  Assessment, ClubMembership, Recommendation, RecommendationStatus, WeeklyAnalytics,
} from "@/types";
import {
  COLLECTION_SCHEMAS, assertValidDoc, parseFirestoreDoc, parseFirestoreDocs,
} from "@/lib/data/schemas";
import { env } from "@/lib/env";
import { cleanAnswers, missingRequired, type Answers } from "@/utils/assessmentFlow";
import { getIsoWeekId } from "@/utils/dates";
import type { Caller } from "../auth";
import { HttpError } from "../http";

/**
 * Server-side response submission. The stored response stays account-linked
 * (duplicate/eligibility control) but is never readable by presidents/admins
 * through the app or rules; only the owner can read it back.
 */
export async function submitAssessmentResponse(
  db: Firestore,
  input: { caller: Caller; assessmentId: string; answers: Answers; now?: number },
): Promise<{ ok: true }> {
  const now = input.now ?? Date.now();
  await db.runTransaction(async (tx) => {
    const assessmentRef = db.doc(`assessments/${input.assessmentId}`);
    const assessmentSnap = await tx.get(assessmentRef);
    const assessment = assessmentSnap.exists
      ? parseFirestoreDoc<Assessment>(
          "assessments", COLLECTION_SCHEMAS.assessments, assessmentSnap.id, assessmentSnap.data())
      : null;
    if (!assessment) throw new HttpError(404, "Assessment not found");
    if (assessment.status !== "open") throw new HttpError(409, "This assessment is closed");
    const clubId = assessment.clubId;
    const [clubSnap, membershipSnap, existing] = await Promise.all([
      tx.get(db.doc(`clubs/${clubId}`)),
      tx.get(db.doc(`club_memberships/${clubId}_${input.caller.uid}`)),
      tx.get(db.doc(`assessment_responses/${input.assessmentId}_${input.caller.uid}`)),
    ]);
    if (!clubSnap.exists || clubSnap.data()!.status !== "active") {
      throw new HttpError(409, "This club is not active");
    }
    const membership = membershipSnap.exists
      ? parseFirestoreDoc<ClubMembership>(
          "club_memberships", COLLECTION_SCHEMAS.club_memberships, membershipSnap.id, membershipSnap.data())
      : null;
    if (!membership || membership.status !== "approved") {
      throw new HttpError(403, "Only approved club members can do this");
    }
    if (existing.exists) throw new HttpError(409, "You already answered this assessment");
    const questions = assessment.questions;
    if (missingRequired(questions, input.answers).length > 0) {
      throw new HttpError(400, "Answer every required question");
    }
    const answers = cleanAnswers(questions, input.answers);
    if (Object.keys(answers).length !== Object.keys(input.answers).length) {
      throw new HttpError(400, "Invalid answer");
    }
    const responseDoc = {
      assessmentId: input.assessmentId,
      clubId,
      userId: input.caller.uid,
      answers,
      submittedAt: now,
    };
    assertValidDoc(
      "assessment_responses", COLLECTION_SCHEMAS.assessment_responses,
      `${input.assessmentId}_${input.caller.uid}`, responseDoc,
    );
    tx.set(db.doc(`assessment_responses/${input.assessmentId}_${input.caller.uid}`), responseDoc);
  });
  return { ok: true };
}

/** Allowed recommendation transitions; anything else is a 409. */
export const RECOMMENDATION_TRANSITIONS: Record<RecommendationStatus, RecommendationStatus[]> = {
  not_started: ["in_progress", "completed", "dismissed"],
  in_progress: ["not_started", "completed", "dismissed"],
  completed: ["in_progress"], // reopen
  dismissed: ["not_started"], // restore
};

/**
 * Recommendation status changes are server-validated: authorization,
 * transition rules, completion values snapshotted from stored analytics
 * only (client-supplied values are rejected by the strict API schema),
 * and an audit log entry per change, all in one transaction.
 */
export async function setRecommendationStatus(
  db: Firestore,
  input: { caller: Caller; recommendationId: string; status: RecommendationStatus; now?: number },
): Promise<{ ok: true; status: RecommendationStatus }> {
  const now = input.now ?? Date.now();
  await db.runTransaction(async (tx) => {
    const ref = db.doc(`recommendations/${input.recommendationId}`);
    const snap = await tx.get(ref);
    const rec = snap.exists
      ? parseFirestoreDoc<Recommendation>(
          "recommendations", COLLECTION_SCHEMAS.recommendations, snap.id, snap.data())
      : null;
    if (!rec) throw new HttpError(404, "Recommendation not found");
    const clubSnap = await tx.get(db.doc(`clubs/${rec.clubId}`));
    if (!clubSnap.exists) throw new HttpError(404, "Club not found");
    if (input.caller.role !== "admin" && clubSnap.data()!.presidentId !== input.caller.uid) {
      throw new HttpError(403, "You do not manage this club");
    }
    const from = rec.status as RecommendationStatus;
    if (from === input.status) return; // idempotent no-op, no audit noise
    if (!RECOMMENDATION_TRANSITIONS[from]?.includes(input.status)) {
      throw new HttpError(409, `Cannot move a recommendation from ${from} to ${input.status}`);
    }
    const patch: Record<string, unknown> = { status: input.status, updatedAt: now };
    if (input.status === "completed") {
      patch.completedAt = now;
      patch.completedWeekId = getIsoWeekId(new Date(now));
      if (rec.metricKey) {
        const analytics = await tx.get(db.collection("analytics").where("clubId", "==", rec.clubId).orderBy("weekId", "desc").limit(104));
        const rows = parseFirestoreDocs<WeeklyAnalytics>(
          "analytics", COLLECTION_SCHEMAS.analytics,
          analytics.docs.map((d) => ({ id: d.id, data: d.data() })),
        )
          .filter((row) => row.weekId <= String(patch.completedWeekId))
          .sort((a, b) => a.weekId.localeCompare(b.weekId));
        for (const row of [...rows].reverse()) {
          const metric = row.metrics.find(
            (m) => m.metricKey === rec.metricKey && m.responseCount >= env.minResponses,
          );
          if (metric) {
            patch.valueAtCompletion = metric.average;
            patch.valueAtCompletionWeekId = row.weekId;
            break;
          }
        }
      }
    } else {
      // Reopen/restore/dismiss clears every completion and measurement value.
      for (const field of [
        "completedAt", "valueAtCompletion", "valueAtCompletionWeekId", "completedWeekId",
        "measuredValue", "measuredWeekId", "measuredChange", "measuredDirection", "measuredNotifiedAt",
      ]) patch[field] = FieldValue.delete();
      if (rec.baselineValue !== undefined && rec.baselineValue !== null) {
        patch.measurementStatus = "pending";
      }
    }
    tx.update(ref, patch);
    tx.set(db.collection("audit_logs").doc(), {
      action: "recommendation_status_changed",
      clubId: rec.clubId,
      recommendationId: input.recommendationId,
      actorId: input.caller.uid,
      actorRole: input.caller.role,
      fromStatus: from,
      toStatus: input.status,
      ...(patch.valueAtCompletion !== undefined
        ? { valueAtCompletion: patch.valueAtCompletion, valueAtCompletionWeekId: patch.valueAtCompletionWeekId }
        : {}),
      createdAt: now,
    });
  });
  return { ok: true, status: input.status };
}
