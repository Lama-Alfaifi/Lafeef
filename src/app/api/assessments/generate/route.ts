import { generateAssessmentBody } from "@/lib/contracts/api";
import { requireClubAccess } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";
import { generateAssessmentForClub } from "@/lib/server/pipeline";

export const maxDuration = 60;

export const POST = handle(async (req) => {
  const { clubId } = generateAssessmentBody.parse(await req.clone().json());
  const { caller } = await requireClubAccess(req, clubId, true);
  enforceRateLimit(req, { policy: "ai", route: "/api/assessments/generate", userId: caller.uid, clubId });
  return generateAssessmentForClub(clubId);
});
