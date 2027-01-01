import { collection, doc, getDoc, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { collectDocs, listDocsPage, withId } from "@/lib/firebase/helpers";
import { collectPages, type Page, type PageRequest } from "@/lib/pagination";
import { apiGet, apiPost } from "@/lib/api";
import type { ClubMembership } from "@/types";

const SORT = [{ field: "requestedAt", direction: "desc" as const }];

export const listMyMembershipsPage = (uid: string, req: PageRequest = {}) =>
  listDocsPage<ClubMembership>(
    query(collection(db, "club_memberships"), where("userId", "==", uid)), "club_memberships", SORT, req,
  );
export const listMyMemberships = (uid: string) =>
  collectDocs<ClubMembership>(
    query(collection(db, "club_memberships"), where("userId", "==", uid)), "club_memberships", SORT,
  );
export async function getMembership(clubId: string, uid: string): Promise<ClubMembership | null> {
  const s = await getDoc(doc(db, "club_memberships", `${clubId}_${uid}`));
  return withId<ClubMembership>(s, "club_memberships");
}
export const listClubMembershipsPage = (clubId: string, req: PageRequest = {}) =>
  listDocsPage<ClubMembership>(
    query(collection(db, "club_memberships"), where("clubId", "==", clubId)), "club_memberships", SORT, req,
  );
export const listClubMemberships = (clubId: string) =>
  collectDocs<ClubMembership>(
    query(collection(db, "club_memberships"), where("clubId", "==", clubId)), "club_memberships", SORT,
  );
/** Admin dashboard aggregate input, via bounded pages. */
export const listAllMemberships = () =>
  collectDocs<ClubMembership>(collection(db, "club_memberships"), "club_memberships", SORT);
/** Student cancels a pending request or leaves a club (server transaction). */
export const withdraw = (clubId: string) => apiPost("/api/memberships/withdraw", { clubId });

// Server-side so the president is notified and state transitions are validated.
export const requestToJoin = (clubId: string) => apiPost("/api/memberships/request", { clubId });
export const decideMembership = (clubId: string, userId: string, decision: "approved" | "rejected" | "removed") =>
  apiPost("/api/memberships/decide", { clubId, userId, decision });

export interface MemberRow {
  userId: string; status: string; requestedAt: number; approvedAt: number | null; name: string; universityId: string | null;
}
export async function listMemberRowsPage(clubId: string, req: PageRequest = {}): Promise<Page<MemberRow>> {
  const params = new URLSearchParams({ clubId });
  if (req.limit) params.set("limit", String(req.limit));
  if (req.cursor) params.set("cursor", req.cursor);
  const data = await apiGet<{ members: MemberRow[]; nextCursor: string | null; hasMore: boolean; limit: number }>(
    `/api/president/members?${params}`,
  );
  return { items: data.members, nextCursor: data.nextCursor, hasMore: data.hasMore, limit: data.limit };
}
export const listMemberRows = (clubId: string) =>
  collectPages((req) => listMemberRowsPage(clubId, req));
