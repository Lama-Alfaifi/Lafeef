import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { requireClubAccess } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { notify } from "@/lib/server/notify";
import { idSchema } from "@/lib/ids";

const body = z.object({
  clubId: idSchema, 
  userId: idSchema,
  decision: z.enum(["approved", "rejected", "removed"]),
});

const ALLOWED: Record<string, string[]> = { pending: ["approved", "rejected"], approved: ["removed"] };

export const POST = handle(async (req) => {
  const { clubId, userId, decision } = body.parse(await req.clone().json());
  const { caller, club } = await requireClubAccess(req, clubId);

  const ref = adminDb().doc(`club_memberships/${clubId}_${userId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpError(404, "Membership not found");
  const current = snap.data()!.status as string;
  if (!ALLOWED[current]?.includes(decision)) throw new HttpError(409, `Cannot change a ${current} membership to ${decision}`);

  await ref.update({
    status: decision,
    approvedBy: caller.uid,
    ...(decision === "approved" ? { approvedAt: Date.now() } : {}),
  });

  const text = {
    approved: `Your request to join ${club.name} was approved.`,
    rejected: `Your request to join ${club.name} was declined.`,
    removed: `You were removed from ${club.name}.`,
  }[decision];
  await notify(userId, { type: `membership_${decision}`, title: "Membership update", body: text, link: "/my-clubs" });
  return { ok: true };
});
