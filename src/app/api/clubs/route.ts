import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { listVisibleClubsPage } from "@/lib/server/domain/discovery";
import { pageRequestFromParams } from "@/lib/pagination";
import { handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

/** Active clubs for discovery; inactive/contact data only for authorized users. */
export const GET = handle(async (req) => {
  const caller = await requireUser(req);
  enforceRateLimit(req, { policy: "announcementRead", route: "/api/clubs", userId: caller.uid });
  const page = await listVisibleClubsPage(adminDb(), caller, pageRequestFromParams(new URL(req.url).searchParams));
  return { clubs: page.items, nextCursor: page.nextCursor, hasMore: page.hasMore, limit: page.limit };
});
