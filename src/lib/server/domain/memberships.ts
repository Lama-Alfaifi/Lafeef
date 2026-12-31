import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import type { Caller } from "../auth";
import { HttpError } from "../http";
import { safeNotify } from "../notify";

export type MembershipDecision = "approved" | "rejected" | "removed";
const ALLOWED: Record<string, MembershipDecision[]> = {
  pending: ["approved", "rejected"],
  approved: ["removed"],
};

export async function requestMembership(
  db: Firestore,
  input: { caller: Caller; clubId: string; now?: number },
) {
  const now = input.now ?? Date.now();
  const result = await db.runTransaction(async (tx) => {
    const clubRef = db.doc(`clubs/${input.clubId}`);
    const membershipRef = db.doc(`club_memberships/${input.clubId}_${input.caller.uid}`);
    const [clubSnap, membershipSnap] = await Promise.all([tx.get(clubRef), tx.get(membershipRef)]);
    if (!clubSnap.exists) throw new HttpError(404, "Club not found");
    const club = clubSnap.data()!;
    if (club.status !== "active") throw new HttpError(409, "This club is not accepting members");
    if (membershipSnap.exists && ["pending", "approved"].includes(String(membershipSnap.data()!.status))) {
      throw new HttpError(409, membershipSnap.data()!.status === "approved" ? "You are already a member" : "Your request is already pending");
    }
    tx.set(membershipRef, {
      clubId: input.clubId, userId: input.caller.uid, role: "member", status: "pending", requestedAt: now,
    });
    return { clubName: String(club.name ?? ""), presidentId: club.presidentId as string | null };
  });
  if (result.presidentId) {
    await safeNotify(result.presidentId, {
      type: "membership_request",
      title: "New membership request",
      body: `${input.caller.name || "A student"} asked to join ${result.clubName}.`,
      link: "/president/requests",
    }, { db, now, dedupeKey: `membership-request-${input.clubId}-${input.caller.uid}-${now}` });
  }
  return { ok: true as const };
}

export async function decideMembership(
  db: Firestore,
  input: { caller: Caller; clubId: string; userId: string; decision: MembershipDecision; now?: number },
) {
  const now = input.now ?? Date.now();
  const result = await db.runTransaction(async (tx) => {
    const clubRef = db.doc(`clubs/${input.clubId}`);
    const membershipRef = db.doc(`club_memberships/${input.clubId}_${input.userId}`);
    const [clubSnap, membershipSnap] = await Promise.all([tx.get(clubRef), tx.get(membershipRef)]);
    if (!clubSnap.exists) throw new HttpError(404, "Club not found");
    if (clubSnap.data()!.presidentId !== input.caller.uid) throw new HttpError(403, "You do not manage this club");
    if (!membershipSnap.exists) throw new HttpError(404, "Membership not found");
    const current = String(membershipSnap.data()!.status);
    if (!ALLOWED[current]?.includes(input.decision)) {
      throw new HttpError(409, `Cannot change a ${current} membership to ${input.decision}`);
    }
    tx.update(membershipRef, {
      status: input.decision,
      approvedBy: input.caller.uid,
      decidedAt: now,
      ...(input.decision === "approved" ? { approvedAt: now } : {}),
    });
    return { clubName: String(clubSnap.data()!.name ?? "") };
  });
  const text = {
    approved: `Your request to join ${result.clubName} was approved.`,
    rejected: `Your request to join ${result.clubName} was declined.`,
    removed: `You were removed from ${result.clubName}.`,
  }[input.decision];
  await safeNotify(input.userId, {
    type: `membership_${input.decision}`, title: "Membership update", body: text, link: "/my-clubs",
  }, { db, now, dedupeKey: `membership-decision-${input.clubId}-${input.userId}-${now}` });
  return { ok: true as const };
}

export async function withdrawMembership(
  db: Firestore,
  input: { caller: Caller; clubId: string },
) {
  await db.runTransaction(async (tx) => {
    const clubRef = db.doc(`clubs/${input.clubId}`);
    const membershipRef = db.doc(`club_memberships/${input.clubId}_${input.caller.uid}`);
    const [clubSnap, membershipSnap] = await Promise.all([tx.get(clubRef), tx.get(membershipRef)]);
    if (!membershipSnap.exists) throw new HttpError(404, "Membership not found");
    if (clubSnap.exists && clubSnap.data()!.presidentId === input.caller.uid) {
      throw new HttpError(409, "The club president cannot withdraw membership before presidency is transferred");
    }
    tx.delete(membershipRef);
  });
  return { ok: true as const };
}
