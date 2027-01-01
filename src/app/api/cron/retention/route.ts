import { adminDb } from "@/lib/firebase/admin";
import { assertCronAuthorized } from "@/lib/server/cronAuth";
import { deleteExpiredResponses, retentionConfigFromEnv } from "@/lib/server/domain/retention";
import { handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

export const maxDuration = 300;

/** Daily retention job. Add ?dryRun=1 to count without deleting. */
export const GET = handle(async (req) => {
  enforceRateLimit(req, { policy: "cron", route: "/api/cron/retention" });
  assertCronAuthorized(req);
  const dryRun = new URL(req.url).searchParams.get("dryRun") === "1";
  return deleteExpiredResponses(adminDb(), { ...retentionConfigFromEnv(), dryRun, actor: "cron" });
});
