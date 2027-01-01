import { checkInBody } from "@/lib/contracts/api";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { checkinSecret } from "@/lib/server/checkin";
import { checkInStudent } from "@/lib/server/domain/events";
import { HttpError, handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";
import { verifyPass } from "@/lib/checkin/token";

export const POST = handle(async (req) => {
  const caller = await requireUser(req, ["president", "admin"]);
  const { eventId, token } = checkInBody.parse(await req.json());
  enforceRateLimit(req, { policy: "checkin", route: "/api/events/checkin", userId: caller.uid, clubId: eventId });
  const result = verifyPass(token, checkinSecret());
  if (!result.ok) {
    if (result.reason === "expired") throw new HttpError(410, "This pass has expired");
    throw new HttpError(400, "Invalid pass");
  }
  if (result.claims.eventId !== eventId) throw new HttpError(400, "This pass is for a different event");
  return checkInStudent(adminDb(), { caller, eventId, studentId: result.claims.userId });
});
