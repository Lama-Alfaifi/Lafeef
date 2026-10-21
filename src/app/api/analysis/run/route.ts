import { z } from "zod";
import { requireClubAccess } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { closeAssessment, runAnalysisForClub } from "@/lib/server/pipeline";
import { idSchema } from "@/lib/ids";

export const maxDuration = 120;
const body = z.object({ clubId: idSchema, weekId: z.string().regex(/^\d{4}-W\d{2}$/) });

/** Closes the week's assessment (no late answers) and runs analytics + AI analysis. */
export const POST = handle(async (req) => {
  const { clubId, weekId } = body.parse(await req.clone().json());
  await requireClubAccess(req, clubId, true);
  await closeAssessment(clubId, weekId);
  return runAnalysisForClub(clubId, weekId);
});
