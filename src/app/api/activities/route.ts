import { adminDb } from "@/lib/firebase/admin";
import { ID_PATTERN } from "@/lib/ids";
import { requireUser } from "@/lib/server/auth";
import { listVisibleActivitiesPage } from "@/lib/server/domain/discovery";
import { pageRequestFromParams } from "@/lib/pagination";
import { HttpError, handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

export const GET = handle(async (req) => {
  const caller = await requireUser(req);
  enforceRateLimit(req, { policy: "announcementRead", route: "/api/activities", userId: caller.uid });
  const params = new URL(req.url).searchParams;
  const clubId = params.get("clubId") ?? "";
  if (!ID_PATTERN.test(clubId)) throw new HttpError(400, "Invalid club");
  const page = await listVisibleActivitiesPage(adminDb(), caller, clubId, pageRequestFromParams(params));
  return { activities: page.items, nextCursor: page.nextCursor, hasMore: page.hasMore, limit: page.limit };
});
