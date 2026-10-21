import "server-only";
import type { Club, Role } from "@/types";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { HttpError } from "./http";

export interface Caller { uid: string; role: Role; name: string }

/** Verifies the Firebase ID token and loads the caller's role from Firestore (fresher than token claims). */
export async function requireUser(req: Request, roles?: Role[]): Promise<Caller> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw new HttpError(401, "Not authenticated");

  let uid: string;
  try {
    uid = (await adminAuth().verifyIdToken(token)).uid;
  } catch {
    throw new HttpError(401, "Invalid or expired session");
  }
  const snap = await adminDb().doc(`users/${uid}`).get();
  if (!snap.exists) throw new HttpError(403, "Account is not set up");
  const data = snap.data()!;
  const role = (data.role ?? "student") as Role;
  if (roles && !roles.includes(role)) throw new HttpError(403, "You do not have access to this action");
  return { uid, role, name: String(data.name ?? "") };
}

export async function getClubOrThrow(clubId: string): Promise<Club> {
  const snap = await adminDb().doc(`clubs/${clubId}`).get();
  if (!snap.exists) throw new HttpError(404, "Club not found");
  return { id: snap.id, ...snap.data() } as Club;
}

/** Caller must be the club's president (or an admin when allowAdmin is true). */
export async function requireClubAccess(req: Request, clubId: string, allowAdmin = false) {
  const caller = await requireUser(req, allowAdmin ? ["president", "admin"] : ["president"]);
  const club = await getClubOrThrow(clubId);
  if (caller.role !== "admin" && club.presidentId !== caller.uid)
    throw new HttpError(403, "You do not manage this club");
  return { caller, club };
}
