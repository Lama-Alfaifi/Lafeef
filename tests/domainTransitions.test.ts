import { describe, expect, it } from "vitest";
import { decideMembership, requestMembership } from "@/lib/server/domain/memberships";
import { createNomination, respondToNomination } from "@/lib/server/domain/presidency";
import { checkInStudent, setRsvp } from "@/lib/server/domain/events";
import { FakeFirestore, asFirestore } from "./helpers/fakeFirestore";

const NOW = Date.UTC(2026, 9, 5, 12);
const student = { uid: "u1", role: "student" as const, name: "Student One" };
const president = { uid: "pres1", role: "president" as const, name: "President" };
const admin = { uid: "admin1", role: "admin" as const, name: "Admin" };

function seed(fake = new FakeFirestore()) {
  fake.seed("clubs/club1", { name: "Robotics", status: "active", presidentId: "pres1", categoryId: "cat1" });
  fake.seed("clubs/club2", { name: "Chess", status: "active", presidentId: "pres2", categoryId: "cat1" });
  fake.seed("users/u1", { uid: "u1", name: "Student One", role: "student" });
  fake.seed("users/pres1", { uid: "pres1", name: "President", role: "president" });
  fake.seed("users/pres2", { uid: "pres2", name: "President Two", role: "president" });
  fake.seed("users/admin1", { uid: "admin1", name: "Admin", role: "admin" });
  return fake;
}

describe("membership transitions", () => {
  it("concurrent duplicate requests create one pending membership and one notification", async () => {
    const fake = seed();
    const db = asFirestore(fake);
    const results = await Promise.allSettled([
      requestMembership(db, { caller: student, clubId: "club1", now: NOW }),
      requestMembership(db, { caller: student, clubId: "club1", now: NOW }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(fake.all("club_memberships")).toHaveLength(1);
    expect(fake.all("notifications")).toHaveLength(1);
  });

  it("concurrent contradictory decisions settle on exactly one transition", async () => {
    const fake = seed();
    fake.seed("club_memberships/club1_u1", { clubId: "club1", userId: "u1", role: "member", status: "pending", requestedAt: NOW });
    const db = asFirestore(fake);
    const results = await Promise.allSettled([
      decideMembership(db, { caller: president, clubId: "club1", userId: "u1", decision: "approved", now: NOW }),
      decideMembership(db, { caller: president, clubId: "club1", userId: "u1", decision: "rejected", now: NOW }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(["approved", "rejected"]).toContain(fake.raw("club_memberships/club1_u1")?.status);
    expect(fake.all("notifications")).toHaveLength(1);
  });
});

describe("presidency transitions", () => {
  it("rejects nominating a user who already presides over another club", async () => {
    const fake = seed();
    await expect(createNomination(asFirestore(fake), { admin, clubId: "club2", userId: "pres1", now: NOW }))
      .rejects.toThrow(/Only students|already presides/);
  });

  it("concurrent acceptance of two nominations yields exactly one presidency", async () => {
    const fake = seed();
    fake.seed("president_assignments/a1", { clubId: "club1", userId: "u1", assignedBy: "admin1", status: "pending", createdAt: NOW, expiresAt: NOW + 1000 });
    fake.seed("president_assignments/a2", { clubId: "club2", userId: "u1", assignedBy: "admin1", status: "pending", createdAt: NOW, expiresAt: NOW + 1000 });
    const db = asFirestore(fake);
    const results = await Promise.allSettled([
      respondToNomination(db, { caller: student, assignmentId: "a1", accept: true, now: NOW }),
      respondToNomination(db, { caller: student, assignmentId: "a2", accept: true, now: NOW }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(fake.all("clubs").filter((c) => c.data.presidentId === "u1")).toHaveLength(1);
    expect(fake.raw("users/u1")?.role).toBe("president");
  });

  it("expired nominations are marked expired and cannot be accepted", async () => {
    const fake = seed();
    fake.seed("president_assignments/old", { clubId: "club1", userId: "u1", assignedBy: "admin1", status: "pending", createdAt: NOW - 8 * 86400000 });
    await expect(respondToNomination(asFirestore(fake), { caller: student, assignmentId: "old", accept: true, now: NOW }))
      .rejects.toThrow(/expired/);
    expect(fake.raw("president_assignments/old")?.status).toBe("expired");
    expect(fake.raw("clubs/club1")?.presidentId).toBe("pres1");
  });
});

describe("RSVP/check-in transitions", () => {
  function seedEvent(fake: FakeFirestore) {
    fake.seed("events/event1", { clubId: "club1", title: "Meetup", description: "", startsAt: NOW, createdBy: "pres1", hours: 2 });
    fake.seed("club_memberships/club1_u1", { clubId: "club1", userId: "u1", role: "member", status: "approved", requestedAt: NOW });
    fake.seed("event_rsvps/event1_u1", { eventId: "event1", clubId: "club1", userId: "u1", createdAt: NOW });
    return fake;
  }

  it("cancel vs check-in race resolves to one consistent outcome", async () => {
    const fake = seedEvent(seed());
    const db = asFirestore(fake);
    const results = await Promise.allSettled([
      setRsvp(db, { caller: student, eventId: "event1", going: false, now: NOW }),
      checkInStudent(db, { caller: president, eventId: "event1", studentId: "u1", now: NOW }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const attended = !!fake.raw("event_attendance/event1_u1");
    const rsvp = !!fake.raw("event_rsvps/event1_u1");
    expect(attended ? rsvp : !rsvp).toBe(true);
  });

  it("duplicate check-in is idempotent", async () => {
    const fake = seedEvent(seed());
    const db = asFirestore(fake);
    await expect(checkInStudent(db, { caller: president, eventId: "event1", studentId: "u1", now: NOW }))
      .resolves.toMatchObject({ alreadyCheckedIn: false });
    await expect(checkInStudent(db, { caller: president, eventId: "event1", studentId: "u1", now: NOW + 1000 }))
      .resolves.toMatchObject({ alreadyCheckedIn: true });
    expect(fake.all("event_attendance")).toHaveLength(1);
  });
});
