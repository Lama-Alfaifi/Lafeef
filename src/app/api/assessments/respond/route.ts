import { assessmentResponseBody } from "@/lib/contracts/api";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { submitAssessmentResponse } from "@/lib/server/domain/responses";
import { handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

export const POST = handle(async (req) => {
  const caller = await requireUser(req, ["student"]);
  const body = assessmentResponseBody.parse(await req.json());
  enforceRateLimit(req, { policy: "assessmentResponse", route: "/api/assessments/respond", userId: caller.uid });
  return submitAssessmentResponse(adminDb(), { caller, ...body });
});
