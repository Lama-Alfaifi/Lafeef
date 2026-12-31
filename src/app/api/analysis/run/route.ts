import { runAnalysisBody } from "@/lib/contracts/api";
import { requireClubAccess } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { closeAssessment, runAnalysisForClub } from "@/lib/server/pipeline";

export const maxDuration = 120;

/** Closes an elapsed week and runs analytics + AI analysis. Early close is admin-only with a reason. */
export const POST = handle(async (req) => {
  const { clubId, weekId, reason } = runAnalysisBody.parse(await req.clone().json());
  const { caller } = await requireClubAccess(req, clubId, true);
  await closeAssessment(clubId, weekId, { actorRole: caller.role, actorId: caller.uid, reason });
  return runAnalysisForClub(clubId, weekId);
});
