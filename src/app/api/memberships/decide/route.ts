import { membershipDecisionBody } from "@/lib/contracts/api";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { decideMembership } from "@/lib/server/domain/memberships";
import { handle } from "@/lib/server/http";

export const POST = handle(async (req) => {
  const caller = await requireUser(req, ["president"]);
  const body = membershipDecisionBody.parse(await req.json());
  return decideMembership(adminDb(), { caller, ...body });
});
