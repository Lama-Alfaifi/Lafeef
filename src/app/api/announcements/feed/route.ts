import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { announcementFeedPage } from "@/lib/server/domain/announcements";
import { handle } from "@/lib/server/http";
import { pageRequestFromParams } from "@/lib/pagination";
import { enforceRateLimit } from "@/lib/server/rateLimit";

/** Announcements from every approved club (chunked past the 30-club `in` limit). */
export const GET = handle(async (req) => {
  const user = await requireUser(req, ["student"]);
  enforceRateLimit(req, { policy: "announcementRead", route: "/api/announcements/feed", userId: user.uid });
  const page = await announcementFeedPage(
    adminDb(), user.uid, pageRequestFromParams(new URL(req.url).searchParams),
  );
  return { announcements: page.items, nextCursor: page.nextCursor, hasMore: page.hasMore, limit: page.limit };
});
