import { collection, doc, getDoc, getDocs, limit, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { collectDocs, listDocsPage, withId } from "@/lib/firebase/helpers";
import { chunk, type PageRequest } from "@/lib/pagination";
import { apiPost } from "@/lib/api";
import type { Assessment, AssessmentResponse } from "@/types";

const WEEK_DESC = [{ field: "weekId", direction: "desc" as const }];

export const listClubAssessmentsPage = (clubId: string, req: PageRequest = {}) =>
  listDocsPage<Assessment>(
    query(collection(db, "assessments"), where("clubId", "==", clubId)),
    "assessments", WEEK_DESC, req,
  );
export const listClubAssessments = (clubId: string) =>
  collectDocs<Assessment>(
    query(collection(db, "assessments"), where("clubId", "==", clubId)), "assessments", WEEK_DESC,
  );

export async function getAssessment(id: string): Promise<Assessment | null> {
  const s = await getDoc(doc(db, "assessments", id));
  return withId<Assessment>(s, "assessments");
}

export async function getOpenAssessment(clubId: string): Promise<Assessment | null> {
  const page = await listDocsPage<Assessment>(
    query(collection(db, "assessments"), where("clubId", "==", clubId), where("status", "==", "open")),
    "assessments", WEEK_DESC, { limit: 1 },
  );
  return page.items[0] ?? null;
}
export async function getMyResponse(assessmentId: string, uid: string): Promise<AssessmentResponse | null> {
  const s = await getDoc(doc(db, "assessment_responses", `${assessmentId}_${uid}`));
  return withId<AssessmentResponse>(s, "assessment_responses");
}
export const listMyResponsesPage = (uid: string, req: PageRequest = {}) =>
  listDocsPage<AssessmentResponse>(
    query(collection(db, "assessment_responses"), where("userId", "==", uid)),
    "assessment_responses", [{ field: "submittedAt", direction: "desc" }], req,
  );
export const listMyResponses = (uid: string) =>
  collectDocs<AssessmentResponse>(
    query(collection(db, "assessment_responses"), where("userId", "==", uid)),
    "assessment_responses", [{ field: "submittedAt", direction: "desc" }],
  );

/** One response per student per assessment; validated and stored by the server. */
export async function submitResponse(a: Assessment, _uid: string, answers: Record<string, string | number>) {
  await apiPost("/api/assessments/respond", { assessmentId: a.id, answers });
}

export const generateAssessment = (clubId: string) => apiPost<{ status: string; reason?: string }>("/api/assessments/generate", { clubId });
export const closeAndAnalyze = (clubId: string, weekId: string) =>
  apiPost<{ status: string; message?: string; required?: number; responseCount?: number }>("/api/analysis/run", { clubId, weekId });

export interface PendingAssessment { assessment: Assessment; submitted: boolean }

/**
 * Open assessments for the given clubs, with whether this student answered.
 * Club ids are chunked under the Firestore `in` limit (no per-club queries),
 * and response checks batch by deterministic document id.
 */
export async function listOpenAssessmentsFor(uid: string, clubIds: string[]): Promise<PendingAssessment[]> {
  const unique = [...new Set(clubIds)];
  if (!unique.length) return [];
  const groups = await Promise.all(chunk(unique, 30).map((ids) =>
    collectDocs<Assessment>(
      query(collection(db, "assessments"), where("clubId", "in", ids), where("status", "==", "open")),
      "assessments", WEEK_DESC,
    )));
  const byClub = new Map<string, Assessment>();
  for (const a of groups.flat()) if (!byClub.has(a.clubId)) byClub.set(a.clubId, a);
  const open = unique.flatMap((id) => byClub.get(id) ?? []);
  const answered = new Set<string>();
  await Promise.all(chunk(open, 30).map(async (group) => {
    const snaps = await getDocs(query(
      collection(db, "assessment_responses"),
      where("userId", "==", uid),
      where("assessmentId", "in", group.map((a) => a.id)),
      limit(group.length),
    ));
    snaps.docs.forEach((d) => answered.add(String(d.data().assessmentId)));
  }));
  return open.map((assessment) => ({ assessment, submitted: answered.has(assessment.id) }));
}
