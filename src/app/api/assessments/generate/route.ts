import { generateAssessmentBody } from "@/lib/contracts/api";
import { requireClubAccess } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { generateAssessmentForClub } from "@/lib/server/pipeline";

export const maxDuration = 60;

export const POST = handle(async (req) => {
  const { clubId } = generateAssessmentBody.parse(await req.clone().json());
  await requireClubAccess(req, clubId, true);
  return generateAssessmentForClub(clubId);
});
