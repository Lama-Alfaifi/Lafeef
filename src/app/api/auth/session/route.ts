import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { evaluateEmailEligibility, serverEmailPolicy } from "@/lib/auth/emailPolicy";
import { authenticateToken, eligibilityError, isRole } from "@/lib/server/auth";
import { clearEmailEligibilityClaim, syncUserClaims } from "@/lib/server/domain/adminRole";
import { HttpError, handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

/**
 * Called after sign-in/verification. Re-checks email eligibility server-side
 * and syncs derived claims (role + emailEligible) from the Firestore profile.
 */
export const POST = handle(async (req) => {
  const decoded = await authenticateToken(req);
  enforceRateLimit(req, { policy: "authSession", route: "/api/auth/session", userId: decoded.uid, ip: undefined });
  const eligibility = evaluateEmailEligibility(
    { email: decoded.email, emailVerified: decoded.email_verified === true },
    serverEmailPolicy(),
  );
  if (!eligibility.ok) {
    await clearEmailEligibilityClaim(adminAuth(), decoded.uid);
    throw eligibilityError(eligibility.reason);
  }
  const snap = await adminDb().doc(`users/${decoded.uid}`).get();
  if (!snap.exists || !isRole(snap.data()?.role)) throw new HttpError(403, "Account is not set up");
  const role = snap.data()!.role;
  const synced = await syncUserClaims(adminAuth(), decoded.uid, { role, emailEligible: true });
  return { ok: true, role, synced };
});
