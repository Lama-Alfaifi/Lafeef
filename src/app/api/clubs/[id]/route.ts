import { adminDb } from "@/lib/firebase/admin";
import { ID_PATTERN } from "@/lib/ids";
import { requireUser } from "@/lib/server/auth";
import { getVisibleClub } from "@/lib/server/domain/discovery";
import { HttpError, handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

export const GET = handle(async (req) => {
  const caller = await requireUser(req);
  enforceRateLimit(req, { policy: "announcementRead", route: "/api/clubs/[id]", userId: caller.uid });
  const id = new URL(req.url).pathname.split("/").at(-1) ?? "";
  if (!ID_PATTERN.test(id)) throw new HttpError(404, "Club not found");
  const club = await getVisibleClub(adminDb(), caller, decodeURIComponent(id));
  if (!club) throw new HttpError(404, "Club not found");
  return { club };
});
