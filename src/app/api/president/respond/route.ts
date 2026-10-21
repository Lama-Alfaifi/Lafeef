import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { adminUserIds, notify } from "@/lib/server/notify";
import { idSchema } from "@/lib/ids";

const body = z.object({ assignmentId: idSchema, accept: z.boolean() });

/** The nominated user accepts/declines. Acceptance sets club.presidentId and users.role atomically. */
export const POST = handle(async (req) => {
  const caller = await requireUser(req);
  const { assignmentId, accept } = body.parse(await req.json());
  const db = adminDb();
  const aRef = db.doc(`president_assignments/${assignmentId}`);

  const result = await db.runTransaction(async (tx) => {
    const aSnap = await tx.get(aRef);
    if (!aSnap.exists) throw new HttpError(404, "Assignment not found");
    const a = aSnap.data()!;
    if (a.userId !== caller.uid) throw new HttpError(403, "This assignment is not yours");
    if (a.status !== "pending") throw new HttpError(409, "This assignment was already handled");

    const cRef = db.doc(`clubs/${a.clubId}`);
    const cSnap = await tx.get(cRef);
    if (!cSnap.exists) throw new HttpError(404, "Club not found");
    const previous = cSnap.data()!.presidentId as string | null;

    // Reads must precede writes in a transaction.
    let previousStillPresident = false;
    if (accept && previous && previous !== caller.uid) {
      const others = await tx.get(db.collection("clubs").where("presidentId", "==", previous));
      previousStillPresident = others.docs.some((d) => d.id !== cSnap.id);
    }

    tx.update(aRef, { status: accept ? "accepted" : "declined", respondedAt: Date.now() });
    if (accept) {
      tx.update(cRef, { presidentId: caller.uid, updatedAt: Date.now() });
      tx.update(db.doc(`users/${caller.uid}`), { role: "president" });
      if (previous && previous !== caller.uid && !previousStillPresident)
        tx.update(db.doc(`users/${previous}`), { role: "student" });
    }
    return { clubName: cSnap.data()!.name as string, assignedBy: a.assignedBy as string, previous };
  });

  const admins = [...new Set([result.assignedBy, ...(await adminUserIds())])];
  await notify(admins, {
    type: accept ? "president_accepted" : "president_declined",
    title: accept ? "President assignment accepted" : "President assignment declined",
    body: `${caller.name} ${accept ? "accepted" : "declined"} the president role of ${result.clubName}.`,
    link: "/admin/clubs",
  });
  if (accept && result.previous && result.previous !== caller.uid)
    await notify(result.previous, { type: "president_replaced", title: "Club presidency changed", body: `You are no longer president of ${result.clubName}.` });

  return { ok: true, role: accept ? "president" : caller.role };
});
