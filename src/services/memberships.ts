import { collection, deleteDoc, doc, getDoc, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { listDocs, withId } from "@/lib/firebase/helpers";
import { apiGet, apiPost } from "@/lib/api";
import type { ClubMembership } from "@/types";

export async function listMyMemberships(uid: string): Promise<ClubMembership[]> {
  const items = await listDocs<ClubMembership>(query(collection(db, "club_memberships"), where("userId", "==", uid)));
  return items.sort((a, b) => b.requestedAt - a.requestedAt);
}
export async function getMembership(clubId: string, uid: string): Promise<ClubMembership | null> {
  const s = await getDoc(doc(db, "club_memberships", `${clubId}_${uid}`));
  return s.exists() ? withId<ClubMembership>(s) : null;
}
export async function listClubMemberships(clubId: string): Promise<ClubMembership[]> {
  return listDocs<ClubMembership>(query(collection(db, "club_memberships"), where("clubId", "==", clubId)));
}
/** Student cancels a pending request or leaves a club. */
export const withdraw = (clubId: string, uid: string) => deleteDoc(doc(db, "club_memberships", `${clubId}_${uid}`));

// Server-side so the president is notified and state transitions are validated.
export const requestToJoin = (clubId: string) => apiPost("/api/memberships/request", { clubId });
export const decideMembership = (clubId: string, userId: string, decision: "approved" | "rejected" | "removed") =>
  apiPost("/api/memberships/decide", { clubId, userId, decision });

export interface MemberRow {
  userId: string; status: string; requestedAt: number; approvedAt: number | null; name: string; universityId: string | null;
}
export const listMemberRows = (clubId: string) => apiGet<MemberRow[]>(`/api/president/members?clubId=${encodeURIComponent(clubId)}`);
