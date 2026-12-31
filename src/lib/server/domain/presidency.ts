import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import type { Caller } from "../auth";
import { HttpError } from "../http";
import { adminUserIds, safeNotify } from "../notify";

export const NOMINATION_TTL_MS = 7 * 24 * 60 * 60_000;
export const nominationExpiresAt = (assignment: { createdAt?: number; expiresAt?: number }) =>
  assignment.expiresAt ?? (assignment.createdAt ?? 0) + NOMINATION_TTL_MS;

async function assertNomineeEligible(tx: FirebaseFirestore.Transaction, db: Firestore, userId: string, clubId: string) {
  const [userSnap, presidencies] = await Promise.all([
    tx.get(db.doc(`users/${userId}`)),
    tx.get(db.collection("clubs").where("presidentId", "==", userId)),
  ]);
  if (!userSnap.exists) throw new HttpError(404, "User not found");
  if (userSnap.data()!.role !== "student") throw new HttpError(409, "Only students can be assigned as president");
  if (presidencies.docs.some((d) => d.id !== clubId)) {
    throw new HttpError(409, "This user already presides over another club");
  }
  if (presidencies.docs.some((d) => d.id === clubId)) {
    throw new HttpError(409, "This user is already the president");
  }
}

export async function createNomination(
  db: Firestore,
  input: { admin: Caller; clubId: string; userId: string; now?: number },
) {
  const now = input.now ?? Date.now();
  const assignmentRef = db.collection("president_assignments").doc();
  const result = await db.runTransaction(async (tx) => {
    const clubRef = db.doc(`clubs/${input.clubId}`);
    const [clubSnap, pending] = await Promise.all([
      tx.get(clubRef),
      tx.get(db.collection("president_assignments").where("clubId", "==", input.clubId).where("status", "==", "pending")),
    ]);
    if (!clubSnap.exists) throw new HttpError(404, "Club not found");
    if (clubSnap.data()!.status !== "active") throw new HttpError(409, "This club is not active");
    await assertNomineeEligible(tx, db, input.userId, input.clubId);
    pending.docs.forEach((d) => tx.update(d.ref, { status: "cancelled", respondedAt: now }));
    tx.set(assignmentRef, {
      clubId: input.clubId,
      userId: input.userId,
      assignedBy: input.admin.uid,
      status: "pending",
      createdAt: now,
      expiresAt: now + NOMINATION_TTL_MS,
    });
    return { clubName: String(clubSnap.data()!.name ?? "") };
  });
  await safeNotify(input.userId, {
    type: "president_assignment",
    title: "President assignment",
    body: `You have been nominated as president of ${result.clubName}. Open your notifications to accept or decline.`,
    link: "/notifications",
  }, { db, now, dedupeKey: `president-assignment-${assignmentRef.id}` });
  return { id: assignmentRef.id };
}

export async function createClubWithNomination(
  db: Firestore,
  input: { admin: Caller; club: Record<string, unknown>; categoryId: string; presidentId?: string; now?: number },
) {
  const now = input.now ?? Date.now();
  const clubRef = db.collection("clubs").doc();
  const assignmentRef = input.presidentId ? db.collection("president_assignments").doc() : null;
  await db.runTransaction(async (tx) => {
    const categorySnap = await tx.get(db.doc(`categories/${input.categoryId}`));
    if (!categorySnap.exists) throw new HttpError(400, "Choose an existing category");
    if (input.presidentId) await assertNomineeEligible(tx, db, input.presidentId, clubRef.id);
    tx.set(clubRef, { ...input.club, presidentId: null, createdAt: now, updatedAt: now });
    if (input.presidentId && assignmentRef) {
      tx.set(assignmentRef, {
        clubId: clubRef.id,
        userId: input.presidentId,
        assignedBy: input.admin.uid,
        status: "pending",
        createdAt: now,
        expiresAt: now + NOMINATION_TTL_MS,
      });
    }
  });
  if (input.presidentId && assignmentRef) {
    await safeNotify(input.presidentId, {
      type: "president_assignment",
      title: "President assignment",
      body: `You have been nominated as president of ${String(input.club.name ?? "a club")}. Open your notifications to accept or decline.`,
      link: "/notifications",
    }, { db, now, dedupeKey: `president-assignment-${assignmentRef.id}` });
  }
  return { id: clubRef.id };
}

export async function respondToNomination(
  db: Firestore,
  input: { caller: Caller; assignmentId: string; accept: boolean; now?: number },
) {
  const now = input.now ?? Date.now();
  const result = await db.runTransaction(async (tx) => {
    const assignmentRef = db.doc(`president_assignments/${input.assignmentId}`);
    const assignmentSnap = await tx.get(assignmentRef);
    if (!assignmentSnap.exists) throw new HttpError(404, "Assignment not found");
    const assignment = assignmentSnap.data()!;
    if (assignment.userId !== input.caller.uid) throw new HttpError(403, "This assignment is not yours");
    if (assignment.status !== "pending") throw new HttpError(409, "This assignment was already handled");
    if (nominationExpiresAt(assignment) <= now) {
      tx.update(assignmentRef, { status: "expired", respondedAt: now });
      return { expired: true as const, clubName: "", assignedBy: String(assignment.assignedBy ?? ""), previous: null as string | null };
    }

    const clubRef = db.doc(`clubs/${assignment.clubId}`);
    const callerRef = db.doc(`users/${input.caller.uid}`);
    const [clubSnap, callerSnap, callerPresidencies] = await Promise.all([
      tx.get(clubRef),
      tx.get(callerRef),
      tx.get(db.collection("clubs").where("presidentId", "==", input.caller.uid)),
    ]);
    if (!clubSnap.exists) throw new HttpError(404, "Club not found");
    const club = clubSnap.data()!;
    const previous = club.presidentId as string | null;

    let previousSnap: FirebaseFirestore.DocumentSnapshot | null = null;
    let previousStillPresident = false;
    if (input.accept && previous && previous !== input.caller.uid) {
      const [prevUser, prevClubs] = await Promise.all([
        tx.get(db.doc(`users/${previous}`)),
        tx.get(db.collection("clubs").where("presidentId", "==", previous)),
      ]);
      previousSnap = prevUser;
      previousStillPresident = prevClubs.docs.some((d) => d.id !== clubSnap.id);
    }

    if (input.accept) {
      if (club.status !== "active") throw new HttpError(409, "This club is not active");
      if (!callerSnap.exists || callerSnap.data()!.role !== "student") {
        throw new HttpError(409, "Only students can accept a presidency");
      }
      if (callerPresidencies.docs.some((d) => d.id !== clubSnap.id)) {
        throw new HttpError(409, "You already preside over another club");
      }
      if (previous === input.caller.uid) throw new HttpError(409, "You are already the president");
    }

    tx.update(assignmentRef, { status: input.accept ? "accepted" : "declined", respondedAt: now });
    if (input.accept) {
      tx.update(clubRef, { presidentId: input.caller.uid, updatedAt: now });
      tx.update(callerRef, { role: "president" });
      if (previous && previous !== input.caller.uid && !previousStillPresident && previousSnap?.data()?.role === "president") {
        tx.update(db.doc(`users/${previous}`), { role: "student" });
      }
    }
    return {
      expired: false as const,
      clubName: String(club.name ?? ""),
      assignedBy: String(assignment.assignedBy ?? ""),
      previous,
    };
  });

  if (result.expired) throw new HttpError(410, "This assignment has expired");

  const admins = [...new Set([result.assignedBy, ...(await adminUserIds(db))])].filter(Boolean);
  await safeNotify(admins, {
    type: input.accept ? "president_accepted" : "president_declined",
    title: input.accept ? "President assignment accepted" : "President assignment declined",
    body: `${input.caller.name} ${input.accept ? "accepted" : "declined"} the president role of ${result.clubName}.`,
    link: "/admin/clubs",
  }, { db, now, dedupeKey: `president-response-${input.assignmentId}` });
  if (input.accept && result.previous && result.previous !== input.caller.uid) {
    await safeNotify(result.previous, {
      type: "president_replaced", title: "Club presidency changed", body: `You are no longer president of ${result.clubName}.`,
    }, { db, now, dedupeKey: `president-replaced-${input.assignmentId}` });
  }
  return { ok: true as const, role: input.accept ? "president" as const : input.caller.role };
}
