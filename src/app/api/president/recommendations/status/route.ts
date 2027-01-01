import { recommendationStatusBody } from "@/lib/contracts/api";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { setRecommendationStatus } from "@/lib/server/domain/responses";
import { handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

export const POST = handle(async (req) => {
  const caller = await requireUser(req, ["president", "admin"]);
  const body = recommendationStatusBody.parse(await req.json());
  enforceRateLimit(req, { policy: "adminWrite", route: "/api/president/recommendations/status", userId: caller.uid });
  return setRecommendationStatus(adminDb(), { caller, ...body });
});
