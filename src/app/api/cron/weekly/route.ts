import { adminDb } from "@/lib/firebase/admin";
import { assertCronAuthorized } from "@/lib/server/cronAuth";
import { runWeeklyCron } from "@/lib/server/cronWeekly";
import { handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

export const maxDuration = 300;

/**
 * Weekly job (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`).
 * Per-club close/analyse with catch-up, then this week's generation.
 * Idempotent and resumable: rerunning continues from weekly checkpoints.
 */
export const GET = handle(async (req) => {
  enforceRateLimit(req, { policy: "cron", route: "/api/cron/weekly" });
  assertCronAuthorized(req);
  return runWeeklyCron({ db: adminDb() });
});
