import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { requireClubAccess } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

const body = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/) });

export const POST = handle(async (req) => {
  const { id } = body.parse(await req.json());
  const ref = adminDb().doc(`announcements/${id}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpError(404, "Announcement not found");
  const { caller } = await requireClubAccess(req, String(snap.data()!.clubId), true);
  enforceRateLimit(req, { policy: "announcementWrite", route: "/api/president/announcements/delete", userId: caller.uid, clubId: String(snap.data()!.clubId) });
  await ref.delete();
  return { ok: true };
});