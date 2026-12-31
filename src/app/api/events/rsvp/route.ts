import { rsvpBody } from "@/lib/contracts/api";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { setRsvp } from "@/lib/server/domain/events";
import { handle } from "@/lib/server/http";

export const POST = handle(async (req) => {
  const caller = await requireUser(req, ["student"]);
  const body = rsvpBody.parse(await req.json());
  return setRsvp(adminDb(), { caller, ...body });
});
