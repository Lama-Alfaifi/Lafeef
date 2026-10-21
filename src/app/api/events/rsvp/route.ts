import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { loadEvent, requireApprovedMember } from "@/lib/server/checkin";
import { checkInState } from "@/lib/checkin/window";

const body = z.object({
  eventId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  going: z.boolean(),
});

export const POST = handle(async (req) => {
  const user = await requireUser(req, ["student"]);
  const { eventId, going } = body.parse(await req.json());
  const event = await loadEvent(eventId);
  await requireApprovedMember(event.clubId, user.uid);

  const id = `${eventId}_${user.uid}`;
  const rsvpRef = adminDb().doc(`event_rsvps/${id}`);

  if (!going) {
    const attended = await adminDb().doc(`event_attendance/${id}`).get();
    if (attended.exists) throw new HttpError(409, "You already checked in to this event");
    await rsvpRef.delete();
    return { ok: true, going: false };
  }

  if (checkInState(event.startsAt) === "closed") throw new HttpError(409, "This event has already ended");
  if (!(await rsvpRef.get()).exists) {
    await rsvpRef.set({ eventId, clubId: event.clubId, userId: user.uid, createdAt: Date.now() });
  }
  return { ok: true, going: true };
});