import { adminDb } from "@/lib/firebase/admin";
import { requireClubAccess, requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { requireApprovedMember } from "@/lib/server/checkin";
import type { Announcement } from "@/types/announcements";
import { sortAnnouncements } from "@/utils/announcements";

/** Announcements of one club: its approved members, its president, or an admin. */
export const GET = handle(async (req) => {
  const clubId = new URL(req.url).searchParams.get("clubId") ?? "";
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(clubId)) throw new HttpError(400, "Invalid club");

  const caller = await requireUser(req);
  if (caller.role === "student") await requireApprovedMember(clubId, caller.uid);
  else await requireClubAccess(req, clubId, true);

  // Single equality filter + in-memory sort: no composite index needed at club scale.
  const snap = await adminDb().collection("announcements").where("clubId", "==", clubId).get();
  const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Announcement);
  return { announcements: sortAnnouncements(list).slice(0, 50) };
});