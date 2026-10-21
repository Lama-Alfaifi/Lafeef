import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { getClubOrThrow, requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { notify } from "@/lib/server/notify";
import { idSchema } from "@/lib/ids";

const body = z.object({ clubId: idSchema });

export const POST = handle(async (req) => {
  const user = await requireUser(req, ["student"]);
  const { clubId } = body.parse(await req.json());
  const club = await getClubOrThrow(clubId);
  if (club.status !== "active") throw new HttpError(409, "This club is not accepting members");

  const ref = adminDb().doc(`club_memberships/${clubId}_${user.uid}`);
  const existing = await ref.get();
  if (existing.exists && ["pending", "approved"].includes(existing.data()!.status))
    throw new HttpError(409, existing.data()!.status === "approved" ? "You are already a member" : "Your request is already pending");

  await ref.set({ clubId, userId: user.uid, role: "member", status: "pending", requestedAt: Date.now() });

  if (club.presidentId)
    await notify(club.presidentId, {
      type: "membership_request",
      title: "New membership request",
      body: `${user.name || "A student"} asked to join ${club.name}.`,
      link: "/president/requests",
    });
  return { ok: true };
});
