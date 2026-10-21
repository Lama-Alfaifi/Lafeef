import "server-only";
import type { ClubEvent } from "@/types";
import { adminDb } from "@/lib/firebase/admin";
import { HttpError } from "./http";

export function checkinSecret(): string {
  const s = process.env.CHECKIN_SECRET ?? "";
  if (s.length < 16) throw new Error("CHECKIN_SECRET is missing or shorter than 16 characters.");
  return s;
}

export async function loadEvent(eventId: string): Promise<ClubEvent> {
  const snap = await adminDb().doc(`events/${eventId}`).get();
  if (!snap.exists) throw new HttpError(404, "Event not found");
  return { id: snap.id, ...snap.data() } as ClubEvent;
}

export async function requireApprovedMember(clubId: string, userId: string): Promise<void> {
  const snap = await adminDb().doc(`club_memberships/${clubId}_${userId}`).get();
  if (!snap.exists || snap.data()!.status !== "approved") {
    throw new HttpError(403, "Only approved club members can do this");
  }
}