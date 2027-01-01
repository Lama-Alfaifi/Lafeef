import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";
import { checkinSecret, loadEvent, requireApprovedMember } from "@/lib/server/checkin";
import { createPass } from "@/lib/checkin/token";
import { checkInState, checkInWindow } from "@/lib/checkin/window";

const body = z.object({ eventId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/) });

export const POST = handle(async (req) => {
  const user = await requireUser(req, ["student"]);
  const { eventId } = body.parse(await req.json());
  enforceRateLimit(req, { policy: "checkinPass", route: "/api/events/pass", userId: user.uid, clubId: eventId });
  const event = await loadEvent(eventId);
  await requireApprovedMember(event.clubId, user.uid);

  if (event.archivedAt) throw new HttpError(409, "This event has been archived");
  const state = checkInState(event.startsAt);
  if (state === "early") throw new HttpError(409, "Check-in opens 2 hours before the event");
  if (state === "closed") throw new HttpError(409, "Check-in for this event is closed");

  const rsvp = await adminDb().doc(`event_rsvps/${eventId}_${user.uid}`).get();
  if (!rsvp.exists) throw new HttpError(409, "RSVP to the event first");

  const { closesAt } = checkInWindow(event.startsAt);
  const token = createPass({ eventId, userId: user.uid, expiresAt: closesAt }, checkinSecret());
  return { token, expiresAt: closesAt };
});