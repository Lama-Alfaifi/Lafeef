import { adminDb } from "@/lib/firebase/admin";
import { ID_PATTERN } from "@/lib/ids";
import { requireUser } from "@/lib/server/auth";
import { listVisibleEventsPage } from "@/lib/server/domain/discovery";
import { pageRequestFromParams } from "@/lib/pagination";
import { HttpError, handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

/** Discovery-safe events; member/president/admin views keep full details. */
export const GET = handle(async (req) => {
  const caller = await requireUser(req);
  enforceRateLimit(req, { policy: "announcementRead", route: "/api/events", userId: caller.uid });
  const params = new URL(req.url).searchParams;
  const clubId = params.get("clubId") ?? undefined;
  if (clubId && !ID_PATTERN.test(clubId)) throw new HttpError(400, "Invalid club");
  const page = await listVisibleEventsPage(adminDb(), caller, {
    clubId,
    includeArchived: params.get("includeArchived") === "1",
    ...pageRequestFromParams(params),
  });
  return { events: page.items, nextCursor: page.nextCursor, hasMore: page.hasMore, limit: page.limit };
});
