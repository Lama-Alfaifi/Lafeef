import { collection, doc, getDoc, query, setDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { listDocs, withId } from "@/lib/firebase/helpers";
import { apiPost } from "@/lib/api";
import type { Assessment, AssessmentResponse } from "@/types";

export async function listClubAssessments(clubId: string): Promise<Assessment[]> {
  const items = await listDocs<Assessment>(query(collection(db, "assessments"), where("clubId", "==", clubId)));
  return items.sort((a, b) => b.weekId.localeCompare(a.weekId));
}

export async function getAssessment(id: string): Promise<Assessment | null> {
  const s = await getDoc(doc(db, "assessments", id));
  return s.exists() ? withId<Assessment>(s) : null;
}

export async function getOpenAssessment(clubId: string): Promise<Assessment | null> {
  const items = await listDocs<Assessment>(
    query(collection(db, "assessments"), where("clubId", "==", clubId), where("status", "==", "open")),
  );
  return items.sort((a, b) => b.weekId.localeCompare(a.weekId))[0] ?? null;
}
export async function getMyResponse(assessmentId: string, uid: string): Promise<AssessmentResponse | null> {
  const s = await getDoc(doc(db, "assessment_responses", `${assessmentId}_${uid}`));
  return s.exists() ? withId<AssessmentResponse>(s) : null;
}
export const listMyResponses = (uid: string) =>
  listDocs<AssessmentResponse>(query(collection(db, "assessment_responses"), where("userId", "==", uid)));

/** One response per student per assessment (document id enforces it; rules forbid overwrite). */
export async function submitResponse(a: Assessment, uid: string, answers: Record<string, string | number>) {
  await setDoc(doc(db, "assessment_responses", `${a.id}_${uid}`), {
    assessmentId: a.id, clubId: a.clubId, userId: uid, answers, submittedAt: Date.now(),
  });
}

export const generateAssessment = (clubId: string) => apiPost<{ status: string; reason?: string }>("/api/assessments/generate", { clubId });
export const closeAndAnalyze = (clubId: string, weekId: string) =>
  apiPost<{ status: string; message?: string; required?: number; responseCount?: number }>("/api/analysis/run", { clubId, weekId });

export interface PendingAssessment { assessment: Assessment; submitted: boolean }

/** Open assessments for the given clubs, with whether this student already answered. */
export async function listOpenAssessmentsFor(uid: string, clubIds: string[]): Promise<PendingAssessment[]> {
  const open = (await Promise.all(clubIds.map((id) => getOpenAssessment(id)))).filter((a): a is Assessment => a !== null);
  return Promise.all(open.map(async (assessment) => ({ assessment, submitted: !!(await getMyResponse(assessment.id, uid)) })));
}
