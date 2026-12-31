import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { getMyEventStatus } from "@/lib/server/domain/events";
import { handle } from "@/lib/server/http";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return getMyEventStatus(adminDb(), user.uid);
});
