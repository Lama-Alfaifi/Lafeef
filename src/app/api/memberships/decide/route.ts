import { membershipDecisionBody } from "@/lib/contracts/api";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { decideMembership } from "@/lib/server/domain/memberships";
import { handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

export const POST = handle(async (req) => {
  const caller = await requireUser(req, ["president"]);
  const body = membershipDecisionBody.parse(await req.json());
  enforceRateLimit(req, { policy: "membershipDecision", route: "/api/memberships/decide", userId: caller.uid, clubId: body.clubId });
  return decideMembership(adminDb(), { caller, ...body });
});
