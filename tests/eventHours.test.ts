import { describe, expect, it } from "vitest";
import { sumAttendedHours } from "@/lib/achievements/hours";
import { perClubTotals } from "@/lib/achievements/summary";
import { archiveOrDeleteEvent, checkInStudent, setEventHours } from "@/lib/server/domain/events";
import { FakeFirestore, asFirestore } from "./helpers/fakeFirestore";

const NOW = Date.UTC(2026, 9, 5, 12);
const president = { uid: "pres1", role: "president" as const, name: "President" };

function seed() {
  const fake = new FakeFirestore();
  fake.seed("clubs/club1", { name: "Robotics", status: "active", presidentId: "pres1" });
  fake.seed("users/u1", { uid: "u1", name: "Student One", role: "student" });
  fake.seed("events/event1", { clubId: "club1", title: "Meetup", description: "", startsAt: NOW, createdBy: "pres1", hours: 2 });
  fake.seed("club_memberships/club1_u1", { clubId: "club1", userId: "u1", role: "member", status: "approved", requestedAt: NOW });
  fake.seed("event_rsvps/event1_u1", { eventId: "event1", clubId: "club1", userId: "u1", createdAt: NOW });
  return fake;
}

describe("volunteer hours snapshot and archiving", () => {
  it("check-in snapshots hours; later event edits do not rewrite earned hours", async () => {
    const fake = seed();
    const db = asFirestore(fake);
    await checkInStudent(db, { caller: president, eventId: "event1", studentId: "u1", now: NOW });
    expect(fake.raw("event_attendance/event1_u1")).toMatchObject({ hoursAwarded: 2, hoursSource: "checkin_snapshot" });

    await setEventHours(db, { caller: president, eventId: "event1", hours: 5, now: NOW + 1000 });
    const attendance = fake.all("event_attendance").map((a) => a.data as { eventId: string; clubId: string; hoursAwarded: number });
    expect(sumAttendedHours(attendance, [{ id: "event1", hours: 5 }])).toBe(2);
    expect(perClubTotals(attendance, [{ id: "event1", hours: 5 }])).toEqual([{ clubId: "club1", events: 1, hours: 2 }]);
    expect(fake.all("audit_logs")).toHaveLength(1);
    expect(fake.all("audit_logs")[0]!.data).toMatchObject({ action: "event_hours_updated", previousHours: 2, nextHours: 5, actorId: "pres1" });
  });

  it("legacy attendance without snapshot falls back to current event hours until backfilled", () => {
    expect(sumAttendedHours([{ eventId: "event1" }], [{ id: "event1", hours: 3 }])).toBe(3);
    expect(sumAttendedHours([{ eventId: "event1", hoursAwarded: 0 }], [{ id: "event1", hours: 3 }])).toBe(0);
  });

  it("events with attendance are archived, not deleted; events without attendance are deleted with RSVPs", async () => {
    const fake = seed();
    const db = asFirestore(fake);
    await checkInStudent(db, { caller: president, eventId: "event1", studentId: "u1", now: NOW });
    await expect(archiveOrDeleteEvent(db, { caller: president, eventId: "event1", now: NOW + 1000 }))
      .resolves.toEqual({ ok: true, archived: true });
    expect(fake.raw("events/event1")).toMatchObject({ archivedAt: NOW + 1000, archivedBy: "pres1" });
    expect(fake.raw("event_attendance/event1_u1")).toBeDefined();

    fake.seed("events/event2", { clubId: "club1", title: "Empty", description: "", startsAt: NOW, createdBy: "pres1" });
    fake.seed("event_rsvps/event2_u1", { eventId: "event2", clubId: "club1", userId: "u1", createdAt: NOW });
    await expect(archiveOrDeleteEvent(db, { caller: president, eventId: "event2", now: NOW }))
      .resolves.toEqual({ ok: true, archived: false });
    expect(fake.raw("events/event2")).toBeUndefined();
    expect(fake.raw("event_rsvps/event2_u1")).toBeUndefined();
  });
});
