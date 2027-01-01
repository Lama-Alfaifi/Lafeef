import { adminDb } from "@/lib/firebase/admin";
import { assertCronAuthorized } from "@/lib/server/cronAuth";
import { processNotificationOutbox } from "@/lib/server/domain/notificationOutbox";
import { handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

export const maxDuration = 120;

/** Notification outbox processor: retries due entries, dead-letters exhausted ones. */
export const GET = handle(async (req) => {
  enforceRateLimit(req, { policy: "cron", route: "/api/cron/notifications" });
  assertCronAuthorized(req);
  return processNotificationOutbox(adminDb());
});
