import { membershipRequestBody } from "@/lib/contracts/api";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { requestMembership } from "@/lib/server/domain/memberships";
import { handle } from "@/lib/server/http";

export const POST = handle(async (req) => {
  const caller = await requireUser(req, ["student"]);
  const { clubId } = membershipRequestBody.parse(await req.json());
  return requestMembership(adminDb(), { caller, clubId });
});
