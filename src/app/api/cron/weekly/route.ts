import { adminDb } from "@/lib/firebase/admin";
import { requireServerEnv } from "@/lib/env";
import { HttpError, handle } from "@/lib/server/http";
import { closeAssessment, generateAssessmentForClub, runAnalysisForClub } from "@/lib/server/pipeline";
import { getPreviousWeekId } from "@/utils/dates";

export const maxDuration = 300;

/**
 * Weekly job (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`).
 * For every active club: close + analyse last week, then open this week's assessment.
 * One club failing never stops the others.
 */
export const GET = handle(async (req) => {
  if (req.headers.get("authorization") !== `Bearer ${requireServerEnv("CRON_SECRET")}`)
    throw new HttpError(401, "Unauthorized");

  const clubs = await adminDb().collection("clubs").where("status", "==", "active").get();
  const prev = getPreviousWeekId();
  const results: Record<string, unknown>[] = [];

  for (const club of clubs.docs) {
    const r: Record<string, unknown> = { clubId: club.id };
    try {
      await closeAssessment(club.id, prev, { actorRole: "system", actorId: "cron" });
      r.analysis = await runAnalysisForClub(club.id, prev);
      r.assessment = await generateAssessmentForClub(club.id);
    } catch (e) {
      console.error("weekly job failed for", club.id, e);
      r.error = e instanceof Error ? e.message : "unknown error";
    }
    results.push(r);
  }
  return { processed: results.length, results };
});
