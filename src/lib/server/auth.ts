import "server-only";
import type { DecodedIdToken } from "firebase-admin/auth";
import type { Club, Role } from "@/types";
import { evaluateEmailEligibility, serverEmailPolicy } from "@/lib/auth/emailPolicy";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { HttpError } from "./http";
import { COLLECTION_SCHEMAS, parseFirestoreDoc } from "@/lib/data/schemas";
import type { UserProfile } from "@/types";
import { enforceRateLimit } from "./rateLimit";

export interface Caller { uid: string; role: Role; name: string; email?: string }

const ROLES: Role[] = ["admin", "president", "student"];
export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role);

/**
 * Firestore `users/{uid}.role` is the source of truth. The custom claim is a
 * derived copy for Firestore rules; any admin mismatch fails closed until
 * the session-sync endpoint or an admin grant/revoke repairs it.
 */
export function adminRoleMismatch(docRole: unknown, claimRole: unknown): boolean {
  return (docRole === "admin") !== (claimRole === "admin");
}

export function eligibilityError(reason: string): HttpError {
  if (reason === "unverified") {
    return new HttpError(403, "Verify your university email to continue", { code: "email_unverified" });
  }
  if (reason === "domains_not_configured") {
    return new HttpError(503, "University email domains are not configured", { code: "email_domains_not_configured" });
  }
  return new HttpError(403, "Use a verified university email to continue", { code: "email_domain_not_allowed" });
}

/** Verifies signature, expiry and revocation. Eligibility is checked by callers. */
export async function authenticateToken(req: Request): Promise<DecodedIdToken> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw new HttpError(401, "Not authenticated");
  try {
    return await adminAuth().verifyIdToken(token, true);
  } catch {
    throw new HttpError(401, "Invalid or expired session");
  }
}

export function assertEmailEligible(decoded: DecodedIdToken): void {
  const result = evaluateEmailEligibility(
    { email: decoded.email, emailVerified: decoded.email_verified === true },
    serverEmailPolicy(),
  );
  if (!result.ok) throw eligibilityError(result.reason);
}

/** Authenticated, email-eligible caller with the current Firestore role. */
export async function requireUser(req: Request, roles?: Role[]): Promise<Caller> {
  const decoded = await authenticateToken(req);
  assertEmailEligible(decoded);
  enforceRateLimit(req, {
    policy: "generalUser",
    route: new URL(req.url).pathname,
    userId: decoded.uid,
  });
  const snap = await adminDb().doc(`users/${decoded.uid}`).get();
  if (!snap.exists) throw new HttpError(403, "Account is not set up");
  const profile = parseFirestoreDoc<UserProfile>(
    "users", COLLECTION_SCHEMAS.users, snap.id, { ...snap.data(), uid: snap.id },
  );
  if (!profile || !isRole(profile.role)) throw new HttpError(403, "Account is not set up");
  const data = profile;
  const role = profile.role;
  if (roles?.includes("admin") && role === "admin" && adminRoleMismatch(role, decoded.role)) {
    throw new HttpError(403, "Admin role is not synchronized; sign in again", { code: "admin_role_mismatch" });
  }
  if (roles && !roles.includes(role)) throw new HttpError(403, "You do not have access to this action");
  return { uid: decoded.uid, role, name: String(data.name ?? ""), email: String(decoded.email ?? "") };
}

export async function getClubOrThrow(clubId: string): Promise<Club> {
  const snap = await adminDb().doc(`clubs/${clubId}`).get();
  const club = snap.exists
    ? parseFirestoreDoc<Club>("clubs", COLLECTION_SCHEMAS.clubs, snap.id, snap.data())
    : null;
  if (!club) throw new HttpError(404, "Club not found");
  return club;
}

/** Caller must be the club's president (or an admin when allowAdmin is true). */
export async function requireClubAccess(req: Request, clubId: string, allowAdmin = false) {
  const caller = await requireUser(req, allowAdmin ? ["president", "admin"] : ["president"]);
  const club = await getClubOrThrow(clubId);
  if (caller.role !== "admin" && club.presidentId !== caller.uid)
    throw new HttpError(403, "You do not manage this club");
  return { caller, club };
}
