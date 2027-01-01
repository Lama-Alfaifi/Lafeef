import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import type { Caller } from "../auth";
import { HttpError } from "../http";
import { queueNotificationsTx, safeProcessNotifications } from "../notify";
import { assertValidDoc, assignmentSchema, clubSchema } from "@/lib/data/schemas";

export const NOMINATION_TTL_MS = 7 * 24 * 60 * 60_000;
export const nominationExpiresAt = (assignment: { createdAt?: number; expiresAt?: number }) =>
  assignment.expiresAt ?? (assignment.createdAt ?? 0) + NOMINATION_TTL_MS;

async function assertNomineeEligible(tx: FirebaseFirestore.Transaction, db: Firestore, userId: string, clubId: string) {
  const [userSnap, presidencies] = await Promise.all([
    tx.get(db.doc(`users/${userId}`)),
    tx.get(db.collection("clubs").where("presidentId", "==", userId).limit(2)),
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
      tx.get(db.collection("president_assignments").where("clubId", "==", input.clubId).where("status", "==", "pending").limit(100)),
    ]);
    if (!clubSnap.exists) throw new HttpError(404, "Club not found");
    if (clubSnap.data()!.status !== "active") throw new HttpError(409, "This club is not active");
    await assertNomineeEligible(tx, db, input.userId, input.clubId);
    const queued = await queueNotificationsTx(tx, db, input.userId, {
      type: "president_assignment",
      title: "President assignment",
      body: `You have been nominated as president of ${String(clubSnap.data()!.name ?? "")}. Open your notifications to accept or decline.`,
      link: "/notifications",
    }, { dedupeKey: `president-assignment-${assignmentRef.id}`, now });
    pending.docs.forEach((d) => tx.update(d.ref, { status: "cancelled", respondedAt: now }));
    const assignmentDoc = {
      clubId: input.clubId,
      userId: input.userId,
      assignedBy: input.admin.uid,
      status: "pending",
      createdAt: now,
      expiresAt: now + NOMINATION_TTL_MS,
    };
    assertValidDoc("president_assignments", assignmentSchema, assignmentRef.id, assignmentDoc);
    tx.set(assignmentRef, assignmentDoc);
    return queued;
  });
  await safeProcessNotifications(db, { now, ids: result });
  return { id: assignmentRef.id };
}

export async function createClubWithNomination(
  db: Firestore,
  input: { admin: Caller; club: Record<string, unknown>; categoryId: string; presidentId?: string; now?: number },
) {
  const now = input.now ?? Date.now();
  const clubRef = db.collection("clubs").doc();
  const assignmentRef = input.presidentId ? db.collection("president_assignments").doc() : null;
  const queued = await db.runTransaction(async (tx) => {
    const categorySnap = await tx.get(db.doc(`categories/${input.categoryId}`));
    if (!categorySnap.exists) throw new HttpError(400, "Choose an existing category");
    if (input.presidentId) await assertNomineeEligible(tx, db, input.presidentId, clubRef.id);
    const queuedIds = input.presidentId && assignmentRef
      ? await queueNotificationsTx(tx, db, input.presidentId, {
          type: "president_assignment",
          title: "President assignment",
          body: `You have been nominated as president of ${String(input.club.name ?? "a club")}. Open your notifications to accept or decline.`,
          link: "/notifications",
        }, { dedupeKey: `president-assignment-${assignmentRef.id}`, now })
      : [];
    const clubDoc = { ...input.club, presidentId: null, createdAt: now, updatedAt: now };
    assertValidDoc("clubs", clubSchema, clubRef.id, clubDoc);
    tx.set(clubRef, clubDoc);
    if (input.presidentId && assignmentRef) {
      const assignmentDoc = {
        clubId: clubRef.id,
        userId: input.presidentId,
        assignedBy: input.admin.uid,
        status: "pending",
        createdAt: now,
        expiresAt: now + NOMINATION_TTL_MS,
      };
      assertValidDoc("president_assignments", assignmentSchema, assignmentRef.id, assignmentDoc);
      tx.set(assignmentRef, assignmentDoc);
    }
    return queuedIds;
  });
  await safeProcessNotifications(db, { now, ids: queued });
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
      return { expired: true as const, queued: [] as string[] };
    }

    const clubRef = db.doc(`clubs/${assignment.clubId}`);
    const callerRef = db.doc(`users/${input.caller.uid}`);
    const [clubSnap, callerSnap, callerPresidencies] = await Promise.all([
      tx.get(clubRef),
      tx.get(callerRef),
      tx.get(db.collection("clubs").where("presidentId", "==", input.caller.uid).limit(2)),
    ]);
    if (!clubSnap.exists) throw new HttpError(404, "Club not found");
    const club = clubSnap.data()!;
    const previous = club.presidentId as string | null;

    let previousSnap: FirebaseFirestore.DocumentSnapshot | null = null;
    let previousStillPresident = false;
    if (input.accept && previous && previous !== input.caller.uid) {
      const [prevUser, prevClubs] = await Promise.all([
        tx.get(db.doc(`users/${previous}`)),
        tx.get(db.collection("clubs").where("presidentId", "==", previous).limit(2)),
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

    const adminSnap = await tx.get(db.collection("users").where("role", "==", "admin").limit(100));
    const admins = [...new Set([String(assignment.assignedBy ?? ""), ...adminSnap.docs.map((d) => d.id)])].filter(Boolean);
    const clubName = String(club.name ?? "");
    const queued = [
      ...await queueNotificationsTx(tx, db, admins, {
        type: input.accept ? "president_accepted" : "president_declined",
        title: input.accept ? "President assignment accepted" : "President assignment declined",
        body: `${input.caller.name} ${input.accept ? "accepted" : "declined"} the president role of ${clubName}.`,
        link: "/admin/clubs",
      }, { dedupeKey: `president-response-${input.assignmentId}`, now }),
      ...(input.accept && previous && previous !== input.caller.uid
        ? await queueNotificationsTx(tx, db, previous, {
            type: "president_replaced", title: "Club presidency changed",
            body: `You are no longer president of ${clubName}.`,
          }, { dedupeKey: `president-replaced-${input.assignmentId}`, now })
        : []),
    ];
    tx.update(assignmentRef, { status: input.accept ? "accepted" : "declined", respondedAt: now });
    if (input.accept) {
      tx.update(clubRef, { presidentId: input.caller.uid, updatedAt: now });
      tx.update(callerRef, { role: "president" });
      if (previous && previous !== input.caller.uid && !previousStillPresident && previousSnap?.data()?.role === "president") {
        tx.update(db.doc(`users/${previous}`), { role: "student" });
      }
    }
    return { expired: false as const, queued };
  });

  if (result.expired) throw new HttpError(410, "This assignment has expired");
  await safeProcessNotifications(db, { now, ids: result.queued });
  return { ok: true as const, role: input.accept ? "president" as const : input.caller.role };
}
