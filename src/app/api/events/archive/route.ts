import { archiveEventBody } from "@/lib/contracts/api";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { archiveOrDeleteEvent } from "@/lib/server/domain/events";
import { handle } from "@/lib/server/http";

export const POST = handle(async (req) => {
  const caller = await requireUser(req, ["president", "admin"]);
  const body = archiveEventBody.parse(await req.json());
  return archiveOrDeleteEvent(adminDb(), { caller, ...body });
});
