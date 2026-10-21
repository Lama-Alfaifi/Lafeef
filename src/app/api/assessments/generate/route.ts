import { z } from "zod";
import { requireClubAccess } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { generateAssessmentForClub } from "@/lib/server/pipeline";
import { idSchema } from "@/lib/ids";

export const maxDuration = 60;
const body = z.object({ clubId: idSchema });

export const POST = handle(async (req) => {
  const { clubId } = body.parse(await req.clone().json());
  await requireClubAccess(req, clubId, true);
  return generateAssessmentForClub(clubId);
});