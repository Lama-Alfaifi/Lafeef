import { eventHoursBody } from "@/lib/contracts/api";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { setEventHours } from "@/lib/server/domain/events";
import { handle } from "@/lib/server/http";

export const POST = handle(async (req) => {
  const caller = await requireUser(req, ["president", "admin"]);
  const body = eventHoursBody.parse(await req.json());
  return setEventHours(adminDb(), { caller, ...body });
});
