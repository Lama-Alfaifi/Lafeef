import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { requireClubAccess, requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { checkinSecret, loadEvent, requireApprovedMember } from "@/lib/server/checkin";
import { verifyPass } from "@/lib/checkin/token";
import { checkInState } from "@/lib/checkin/window";

const body = z.object({
  eventId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  token: z.string().min(10).max(600),
});

export const POST = handle(async (req) => {
  await requireUser(req, ["president", "admin"]);
  const { eventId, token } = body.parse(await req.json());
  const event = await loadEvent(eventId);
  const { caller } = await requireClubAccess(req, event.clubId, true);

  const result = verifyPass(token, checkinSecret());
  if (!result.ok) {
    if (result.reason === "expired") throw new HttpError(410, "This pass has expired");
    throw new HttpError(400, "Invalid pass");
  }
  const { userId } = result.claims;
  if (result.claims.eventId !== eventId) throw new HttpError(400, "This pass is for a different event");
  if (checkInState(event.startsAt) === "early") throw new HttpError(409, "Check-in has not opened yet");

  await requireApprovedMember(event.clubId, userId);
  const id = `${eventId}_${userId}`;
  if (!(await adminDb().doc(`event_rsvps/${id}`).get()).exists) {
    throw new HttpError(409, "This student has no RSVP for the event");
  }

  const attendanceRef = adminDb().doc(`event_attendance/${id}`);
  const alreadyCheckedIn = await adminDb().runTransaction(async (tx) => {
    if ((await tx.get(attendanceRef)).exists) return true;
    tx.set(attendanceRef, {
      eventId,
      clubId: event.clubId,
      userId,
      checkedInAt: Date.now(),
      checkedInBy: caller.uid,
    });
    return false;
  });

  const student = await adminDb().doc(`users/${userId}`).get();
  return { ok: true, alreadyCheckedIn, studentName: String(student.data()?.name ?? "") };
});