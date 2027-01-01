import { adminDb } from "@/lib/firebase/admin";
import { requireClubAccess } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { SCAN_MAX_ITEMS } from "@/lib/pagination";
import { scanAll } from "@/lib/server/pagination";
import { enforceRateLimit } from "@/lib/server/rateLimit";

/**
 * Per-event RSVP and check-in counts for one club (counts only, no student
 * data). Reads are chunked cursor scans with a hard cap; `truncated` is
 * reported instead of silently returning partial counts.
 */
export const GET = handle(async (req) => {
  const clubId = new URL(req.url).searchParams.get("clubId") ?? "";
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(clubId)) throw new HttpError(400, "Invalid club");
  const { caller } = await requireClubAccess(req, clubId, true);
  enforceRateLimit(req, { policy: "announcementRead", route: "/api/president/event-attendance", userId: caller.uid, clubId });

  const db = adminDb();
  const scan = (collection: string, field: string) =>
    scanAll(db.collection(collection).where("clubId", "==", clubId), [{ field }], { maxItems: SCAN_MAX_ITEMS })
      .then((docs) => ({ docs, truncated: false }))
      .catch((e: unknown) => {
        if (e instanceof Error && e.message.includes("scan limit")) return { docs: [], truncated: true };
        throw e;
      });
  const [rsvps, attended] = await Promise.all([
    scan("event_rsvps", "createdAt"),
    scan("event_attendance", "checkedInAt"),
  ]);

  const stats: Record<string, { rsvps: number; attended: number }> = {};
  const bucket = (eventId: string) => (stats[eventId] ??= { rsvps: 0, attended: 0 });
  for (const d of rsvps.docs) bucket(String(d.data().eventId)).rsvps += 1;
  for (const d of attended.docs) bucket(String(d.data().eventId)).attended += 1;
  return { stats, truncated: rsvps.truncated || attended.truncated };
});
