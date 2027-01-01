import { membershipRequestBody } from "@/lib/contracts/api";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { requestMembership } from "@/lib/server/domain/memberships";
import { handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

export const POST = handle(async (req) => {
  const caller = await requireUser(req, ["student"]);
  const { clubId } = membershipRequestBody.parse(await req.json());
  enforceRateLimit(req, { policy: "membership", route: "/api/memberships/request", userId: caller.uid, clubId });
  return requestMembership(adminDb(), { caller, clubId });
});
