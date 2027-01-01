import { adminDb } from "@/lib/firebase/admin";
import { requireClubAccess, requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";
import { requireApprovedMember } from "@/lib/server/checkin";
import { listClubAnnouncementsPage } from "@/lib/server/domain/announcements";
import { pageRequestFromParams } from "@/lib/pagination";

/** Announcements of one club: its approved members, its president, or an admin. */
export const GET = handle(async (req) => {
  const params = new URL(req.url).searchParams;
  const clubId = params.get("clubId") ?? "";
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(clubId)) throw new HttpError(400, "Invalid club");

  const caller = await requireUser(req);
  enforceRateLimit(req, { policy: "announcementRead", route: "/api/announcements", userId: caller.uid, clubId });
  if (caller.role === "student") await requireApprovedMember(clubId, caller.uid);
  else await requireClubAccess(req, clubId, true);

  const page = await listClubAnnouncementsPage(adminDb(), clubId, pageRequestFromParams(params));
  return { announcements: page.items, nextCursor: page.nextCursor, hasMore: page.hasMore, limit: page.limit };
});