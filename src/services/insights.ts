import { collection, doc, query, updateDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { listDocs } from "@/lib/firebase/helpers";
import type { Insight, Recommendation, RecommendationStatus, WeeklyAnalytics } from "@/types";

export async function listClubAnalytics(clubId: string): Promise<WeeklyAnalytics[]> {
  const items = await listDocs<WeeklyAnalytics>(query(collection(db, "analytics"), where("clubId", "==", clubId)));
  return items.sort((a, b) => a.weekId.localeCompare(b.weekId)); // oldest → newest (chart order)
}
export const listAllAnalytics = () => listDocs<WeeklyAnalytics>(collection(db, "analytics"));

export const listClubInsights = (clubId: string) =>
  listDocs<Insight>(query(collection(db, "insights"), where("clubId", "==", clubId)));
export const listAllInsights = () => listDocs<Insight>(collection(db, "insights"));

export async function listClubRecommendations(clubId: string): Promise<Recommendation[]> {
  const items = await listDocs<Recommendation>(query(collection(db, "recommendations"), where("clubId", "==", clubId)));
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Status change by the president. On completion we snapshot the latest stored
 * metric value so later weeks can be compared against it.
 */
export async function setRecommendationStatus(rec: Recommendation, status: RecommendationStatus, analytics: WeeklyAnalytics[]) {
  const now = Date.now();
  const patch: Record<string, unknown> = { status, updatedAt: now };
  if (status === "completed") {
    patch.completedAt = now;
    const latest = [...analytics].reverse().find((a) => rec.metricKey && a.metrics.some((m) => m.metricKey === rec.metricKey));
    if (latest && rec.metricKey) {
      patch.valueAtCompletion = latest.metrics.find((m) => m.metricKey === rec.metricKey)!.average;
      patch.completedWeekId = latest.weekId;
    }
  }
  await updateDoc(doc(db, "recommendations", rec.id), patch);
}

export const listAllRecommendations = () => listDocs<Recommendation>(collection(db, "recommendations"));
