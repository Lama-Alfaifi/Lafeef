import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { getMyEventStatus } from "@/lib/server/domain/events";
import { handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  enforceRateLimit(req, { policy: "announcementRead", route: "/api/events/mine", userId: user.uid });
  return getMyEventStatus(adminDb(), user.uid);
});
