import { adminDb } from "@/lib/firebase/admin";
import { requireClubAccess } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";

/** Per-event RSVP and check-in counts for one club (counts only, no student data). */
export const GET = handle(async (req) => {
  const clubId = new URL(req.url).searchParams.get("clubId") ?? "";
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(clubId)) throw new HttpError(400, "Invalid club");
  await requireClubAccess(req, clubId, true);

  const [rsvps, attended] = await Promise.all([
    adminDb().collection("event_rsvps").where("clubId", "==", clubId).get(),
    adminDb().collection("event_attendance").where("clubId", "==", clubId).get(),
  ]);

  const stats: Record<string, { rsvps: number; attended: number }> = {};
  const bucket = (eventId: string) => (stats[eventId] ??= { rsvps: 0, attended: 0 });
  for (const d of rsvps.docs) bucket(String(d.data().eventId)).rsvps += 1;
  for (const d of attended.docs) bucket(String(d.data().eventId)).attended += 1;
  return { stats };
});