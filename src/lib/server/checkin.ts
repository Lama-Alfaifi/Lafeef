import "server-only";
import type { ClubEvent } from "@/types";
import { adminDb } from "@/lib/firebase/admin";
import { HttpError } from "./http";
import { COLLECTION_SCHEMAS, parseFirestoreDoc } from "@/lib/data/schemas";
import type { ClubMembership } from "@/types";

export function checkinSecret(): string {
  const s = process.env.CHECKIN_SECRET ?? "";
  if (s.length < 16) throw new Error("CHECKIN_SECRET is missing or shorter than 16 characters.");
  return s;
}

export async function loadEvent(eventId: string): Promise<ClubEvent> {
  const snap = await adminDb().doc(`events/${eventId}`).get();
  const event = snap.exists
    ? parseFirestoreDoc<ClubEvent>("events", COLLECTION_SCHEMAS.events, snap.id, snap.data())
    : null;
  if (!event) throw new HttpError(404, "Event not found");
  return event;
}

export async function requireApprovedMember(clubId: string, userId: string): Promise<void> {
  const snap = await adminDb().doc(`club_memberships/${clubId}_${userId}`).get();
  const membership = snap.exists
    ? parseFirestoreDoc<ClubMembership>(
        "club_memberships", COLLECTION_SCHEMAS.club_memberships, snap.id, snap.data())
    : null;
  if (!membership || membership.status !== "approved") {
    throw new HttpError(403, "Only approved club members can do this");
  }
}