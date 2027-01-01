import { collection, query, where } from "firebase/firestore";
import { apiPost } from "@/lib/api";
import { db } from "@/lib/firebase/client";
import { collectDocs, listDocsPage } from "@/lib/firebase/helpers";
import type { PageRequest } from "@/lib/pagination";
import type { Insight, Recommendation, RecommendationStatus, WeeklyAnalytics } from "@/types";

const WEEK_ASC = [{ field: "weekId" }];
const CREATED_DESC = [{ field: "createdAt", direction: "desc" as const }];

export const listClubAnalyticsPage = (clubId: string, req: PageRequest = {}) =>
  listDocsPage<WeeklyAnalytics>(
    query(collection(db, "analytics"), where("clubId", "==", clubId)), "analytics", WEEK_ASC, req,
  );
/** Oldest to newest (chart order), via bounded pages. */
export const listClubAnalytics = (clubId: string) =>
  collectDocs<WeeklyAnalytics>(
    query(collection(db, "analytics"), where("clubId", "==", clubId)), "analytics", WEEK_ASC,
  );
export const listAllAnalyticsPage = (req: PageRequest = {}) =>
  listDocsPage<WeeklyAnalytics>(collection(db, "analytics"), "analytics", WEEK_ASC, req);
export const listAllAnalytics = () =>
  collectDocs<WeeklyAnalytics>(collection(db, "analytics"), "analytics", WEEK_ASC);

export const listClubInsightsPage = (clubId: string, req: PageRequest = {}) =>
  listDocsPage<Insight>(
    query(collection(db, "insights"), where("clubId", "==", clubId)), "insights", CREATED_DESC, req,
  );
export const listClubInsights = (clubId: string) =>
  collectDocs<Insight>(
    query(collection(db, "insights"), where("clubId", "==", clubId)), "insights", CREATED_DESC,
  );
export const listAllInsightsPage = (req: PageRequest = {}) =>
  listDocsPage<Insight>(collection(db, "insights"), "insights", CREATED_DESC, req);
export const listAllInsights = () =>
  collectDocs<Insight>(collection(db, "insights"), "insights", CREATED_DESC);

export const listClubRecommendationsPage = (clubId: string, req: PageRequest = {}) =>
  listDocsPage<Recommendation>(
    query(collection(db, "recommendations"), where("clubId", "==", clubId)),
    "recommendations", CREATED_DESC, req,
  );
export const listClubRecommendations = (clubId: string) =>
  collectDocs<Recommendation>(
    query(collection(db, "recommendations"), where("clubId", "==", clubId)),
    "recommendations", CREATED_DESC,
  );

/** Status change by the president; completion values are snapshotted server-side. */
export async function setRecommendationStatus(rec: Recommendation, status: RecommendationStatus, _analytics: WeeklyAnalytics[]) {
  void _analytics;
  await apiPost("/api/president/recommendations/status", { recommendationId: rec.id, status });
}

export const listAllRecommendationsPage = (req: PageRequest = {}) =>
  listDocsPage<Recommendation>(collection(db, "recommendations"), "recommendations", CREATED_DESC, req);
export const listAllRecommendations = () =>
  collectDocs<Recommendation>(collection(db, "recommendations"), "recommendations", CREATED_DESC);
