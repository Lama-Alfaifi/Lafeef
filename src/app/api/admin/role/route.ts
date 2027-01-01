import { z } from "zod";
import { idSchema } from "@/lib/ids";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { setAdminRole } from "@/lib/server/domain/adminRole";
import { HttpError, handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

const body = z.object({ userId: idSchema, admin: z.boolean() }).strict();

/** Grant/revoke admin; updates Firestore role and custom claims together. */
export const POST = handle(async (req) => {
  const caller = await requireUser(req, ["admin"]);
  enforceRateLimit(req, { policy: "adminWrite", route: "/api/admin/role", userId: caller.uid });
  const { userId, admin } = body.parse(await req.json());
  if (!admin && userId === caller.uid) throw new HttpError(409, "You cannot revoke your own admin role");
  if (!admin) {
    const admins = (await adminDb().collection("users").where("role", "==", "admin").count().get()).data().count;
    if (admins <= 1) throw new HttpError(409, "At least one admin must remain");
  }
  return setAdminRole({ auth: adminAuth(), db: adminDb() }, { uid: userId, makeAdmin: admin, actorUid: caller.uid });
});
