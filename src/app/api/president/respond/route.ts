import { respondPresidentBody } from "@/lib/contracts/api";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { respondToNomination } from "@/lib/server/domain/presidency";
import { handle } from "@/lib/server/http";

/** The nominated user accepts/declines. Acceptance is transactional and enforces one presidency. */
export const POST = handle(async (req) => {
  const caller = await requireUser(req);
  const body = respondPresidentBody.parse(await req.json());
  return respondToNomination(adminDb(), { caller, ...body });
});
