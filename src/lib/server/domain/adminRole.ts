import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import type { Role } from "@/types";
import { HttpError } from "../http";

export interface ClaimsAuth {
  getUser(uid: string): Promise<{ customClaims?: Record<string, unknown> }>;
  setCustomUserClaims(uid: string, claims: Record<string, unknown> | null): Promise<void>;
  revokeRefreshTokens(uid: string): Promise<void>;
}

/** Writes the derived claims copy; Firestore remains the role source of truth. */
export async function syncUserClaims(
  auth: ClaimsAuth,
  uid: string,
  input: { role: Role; emailEligible: boolean },
): Promise<boolean> {
  const user = await auth.getUser(uid);
  const current = user.customClaims ?? {};
  if (current.role === input.role && current.emailEligible === input.emailEligible) return false;
  await auth.setCustomUserClaims(uid, { ...current, role: input.role, emailEligible: input.emailEligible });
  return true;
}

export async function clearEmailEligibilityClaim(auth: ClaimsAuth, uid: string): Promise<void> {
  const user = await auth.getUser(uid);
  const current = user.customClaims ?? {};
  if (current.emailEligible !== true) return;
  await auth.setCustomUserClaims(uid, { ...current, emailEligible: false });
  await auth.revokeRefreshTokens(uid);
}

/**
 * Grant/revoke admin in both stores, then revoke refresh tokens so stale
 * claims cannot linger. If the claim write fails, the mismatch fails closed
 * for admin routes/rules until session sync or a retry repairs it.
 */
export async function setAdminRole(
  deps: { auth: ClaimsAuth; db: Firestore },
  input: { uid: string; makeAdmin: boolean; actorUid: string; now?: number },
): Promise<{ uid: string; role: Role }> {
  const now = input.now ?? Date.now();
  const userRef = deps.db.doc(`users/${input.uid}`);
  const snap = await userRef.get();
  if (!snap.exists || !snap.data()?.email || !snap.data()?.name) {
    throw new HttpError(404, "User profile is incomplete");
  }
  let role: Role = "admin";
  if (!input.makeAdmin) {
    const presidencies = await deps.db.collection("clubs").where("presidentId", "==", input.uid).limit(1).get();
    role = presidencies.empty ? "student" : "president";
  }
  await userRef.update({ role });
  const user = await deps.auth.getUser(input.uid);
  await deps.auth.setCustomUserClaims(input.uid, { ...(user.customClaims ?? {}), role });
  await deps.auth.revokeRefreshTokens(input.uid);
  await deps.db.collection("audit_logs").add({
    type: input.makeAdmin ? "admin_granted" : "admin_revoked",
    actorId: input.actorUid,
    targetUserId: input.uid,
    createdAt: now,
  });
  return { uid: input.uid, role };
}
