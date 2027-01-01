import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import type { CheckInResultDto, MyEventStatusDto, RsvpResultDto } from "@/lib/contracts/api";
import { checkInState } from "@/lib/checkin/window";
import { roundHours, validHours } from "@/lib/achievements/hours";
import { FieldValue } from "firebase-admin/firestore";
import type { ArchiveEventResultDto } from "@/lib/contracts/api";
import type { Caller } from "../auth";
import { HttpError } from "../http";
import { assertValidDoc, attendanceSchema } from "@/lib/data/schemas";
import { scanAll } from "../pagination";

const uniqueSorted = (values: string[]) => [...new Set(values.filter(Boolean))].sort();

/** The caller's own RSVP/attendance event ids. Identity comes from auth, never from the client body. */
export async function getMyEventStatus(db: Firestore, userId: string): Promise<MyEventStatusDto> {
  const [rsvps, attendance] = await Promise.all([
    scanAll(db.collection("event_rsvps").where("userId", "==", userId), [{ field: "createdAt" }]),
    scanAll(db.collection("event_attendance").where("userId", "==", userId), [{ field: "checkedInAt" }]),
  ]);
  return {
    rsvps: uniqueSorted(rsvps.map((d) => String(d.data().eventId ?? ""))),
    attended: uniqueSorted(attendance.map((d) => String(d.data().eventId ?? ""))),
  };
}


async function readEventMembershipRsvpAttendance(
  tx: FirebaseFirestore.Transaction,
  db: Firestore,
  eventId: string,
  userId: string,
) {
  const eventRef = db.doc(`events/${eventId}`);
  const eventSnap = await tx.get(eventRef);
  if (!eventSnap.exists) throw new HttpError(404, "Event not found");
  const event = eventSnap.data()!;
  const clubId = String(event.clubId ?? "");
  const [membershipSnap, rsvpSnap, attendanceSnap] = await Promise.all([
    tx.get(db.doc(`club_memberships/${clubId}_${userId}`)),
    tx.get(db.doc(`event_rsvps/${eventId}_${userId}`)),
    tx.get(db.doc(`event_attendance/${eventId}_${userId}`)),
  ]);
  return { eventRef, event, clubId, membershipSnap, rsvpSnap, attendanceSnap };
}

function assertApprovedMember(status: unknown) {
  if (status !== "approved") throw new HttpError(403, "Only approved club members can do this");
}

/** RSVP create/cancel as one transaction with attendance, so cancel/check-in races resolve consistently. */
export async function setRsvp(
  db: Firestore,
  input: { caller: Caller; eventId: string; going: boolean; now?: number },
): Promise<RsvpResultDto> {
  const now = input.now ?? Date.now();
  return db.runTransaction(async (tx) => {
    const { event, clubId, membershipSnap, rsvpSnap, attendanceSnap } =
      await readEventMembershipRsvpAttendance(tx, db, input.eventId, input.caller.uid);
    assertApprovedMember(membershipSnap.data()?.status);
    const rsvpRef = db.doc(`event_rsvps/${input.eventId}_${input.caller.uid}`);
    if (!input.going) {
      if (attendanceSnap.exists) throw new HttpError(409, "You already checked in to this event");
      if (rsvpSnap.exists) tx.delete(rsvpRef);
      return { ok: true, going: false };
    }
    if (event.archivedAt) throw new HttpError(409, "This event has been archived");
    if (checkInState(Number(event.startsAt), now) === "closed") throw new HttpError(409, "This event has already ended");
    if (!rsvpSnap.exists) {
      tx.set(rsvpRef, { eventId: input.eventId, clubId, userId: input.caller.uid, createdAt: now });
    }
    return { ok: true, going: true };
  });
}

/** Check-in revalidates event, club authority, membership and RSVP inside the transaction. */
export async function checkInStudent(
  db: Firestore,
  input: { caller: Caller; eventId: string; studentId: string; now?: number },
): Promise<CheckInResultDto> {
  const now = input.now ?? Date.now();
  return db.runTransaction(async (tx) => {
    const { event, clubId, membershipSnap, rsvpSnap, attendanceSnap } =
      await readEventMembershipRsvpAttendance(tx, db, input.eventId, input.studentId);
    const clubSnap = await tx.get(db.doc(`clubs/${clubId}`));
    if (!clubSnap.exists) throw new HttpError(404, "Club not found");
    if (input.caller.role !== "admin" && clubSnap.data()!.presidentId !== input.caller.uid) {
      throw new HttpError(403, "You do not manage this club");
    }
    if (event.archivedAt) throw new HttpError(409, "This event has been archived");
    if (checkInState(Number(event.startsAt), now) === "early") throw new HttpError(409, "Check-in has not opened yet");
    assertApprovedMember(membershipSnap.data()?.status);
    if (!rsvpSnap.exists) throw new HttpError(409, "This student has no RSVP for the event");
    const studentSnap = await tx.get(db.doc(`users/${input.studentId}`));
    const studentName = String(studentSnap.data()?.name ?? "");
    if (attendanceSnap.exists) return { ok: true, alreadyCheckedIn: true, studentName };
    const attendanceDoc = {
      eventId: input.eventId,
      clubId,
      userId: input.studentId,
      checkedInAt: now,
      checkedInBy: input.caller.uid,
      hoursAwarded: validHours(event.hours) ? roundHours(event.hours) : 0,
      hoursSource: "checkin_snapshot",
    };
    assertValidDoc("event_attendance", attendanceSchema, `${input.eventId}_${input.studentId}`, attendanceDoc);
    tx.set(db.doc(`event_attendance/${input.eventId}_${input.studentId}`), attendanceDoc);
    return { ok: true, alreadyCheckedIn: false, studentName };
  });
}

async function assertEventManager(tx: FirebaseFirestore.Transaction, db: Firestore, caller: Caller, clubId: string) {
  const clubSnap = await tx.get(db.doc(`clubs/${clubId}`));
  if (!clubSnap.exists) throw new HttpError(404, "Club not found");
  if (caller.role !== "admin" && clubSnap.data()!.presidentId !== caller.uid) {
    throw new HttpError(403, "You do not manage this club");
  }
}

/** Archive attended events; delete only events without attendance. */
export async function archiveOrDeleteEvent(
  db: Firestore,
  input: { caller: Caller; eventId: string; now?: number },
): Promise<ArchiveEventResultDto> {
  const now = input.now ?? Date.now();
  return db.runTransaction(async (tx) => {
    const eventRef = db.doc(`events/${input.eventId}`);
    const eventSnap = await tx.get(eventRef);
    if (!eventSnap.exists) throw new HttpError(404, "Event not found");
    const event = eventSnap.data()!;
    await assertEventManager(tx, db, input.caller, String(event.clubId ?? ""));
    const attendance = await tx.get(db.collection("event_attendance").where("eventId", "==", input.eventId).limit(1));
    if (!attendance.empty) {
      if (!event.archivedAt) tx.update(eventRef, { archivedAt: now, archivedBy: input.caller.uid });
      return { ok: true, archived: true };
    }
    // Bounded transaction: with many RSVPs, archive instead of deleting.
    const rsvps = await tx.get(db.collection("event_rsvps").where("eventId", "==", input.eventId).limit(401));
    if (rsvps.size > 400) {
      if (!event.archivedAt) tx.update(eventRef, { archivedAt: now, archivedBy: input.caller.uid });
      return { ok: true, archived: true };
    }
    rsvps.docs.forEach((d) => tx.delete(d.ref));
    tx.delete(eventRef);
    return { ok: true, archived: false };
  });
}

/** Change future/default event hours with an audit record. Existing check-in snapshots are untouched. */
export async function setEventHours(
  db: Firestore,
  input: { caller: Caller; eventId: string; hours: number | null; now?: number },
) {
  const now = input.now ?? Date.now();
  if (input.hours !== null && !validHours(input.hours)) throw new HttpError(400, "Invalid hours");
  const next = input.hours === null ? null : roundHours(input.hours);
  await db.runTransaction(async (tx) => {
    const eventRef = db.doc(`events/${input.eventId}`);
    const eventSnap = await tx.get(eventRef);
    if (!eventSnap.exists) throw new HttpError(404, "Event not found");
    const event = eventSnap.data()!;
    await assertEventManager(tx, db, input.caller, String(event.clubId ?? ""));
    const previous = validHours(event.hours) ? roundHours(event.hours) : null;
    if (previous === next) return;
    tx.update(eventRef, { hours: next === null ? FieldValue.delete() : next });
    const auditRef = db.collection("audit_logs").doc();
    tx.set(auditRef, {
      action: "event_hours_updated",
      actorId: input.caller.uid,
      actorRole: input.caller.role,
      clubId: String(event.clubId ?? ""),
      eventId: input.eventId,
      previousHours: previous,
      nextHours: next,
      createdAt: now,
    });
  });
  return { ok: true as const, hours: next };
}
