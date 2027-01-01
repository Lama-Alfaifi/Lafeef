import { describe, expect, it } from "vitest";
import { getVisibleClub, listVisibleClubs, listVisibleEvents } from "@/lib/server/domain/discovery";
import { FakeFirestore, asFirestore } from "./helpers/fakeFirestore";

const club = (id: string, status: string, presidentId: string | null = "pres") => ({
  name: id, categoryId: "cat", description: "d", mission: "m", goals: [],
  contact: { email: "club@example.edu", phone: "123" },
  socialLinks: [{ platform: "x", url: "https://example.edu" }],
  location: "Room 1", status, presidentId, createdAt: 1, updatedAt: 1,
});

function seed() {
  return new FakeFirestore()
    .seed("clubs/active", club("active", "active"))
    .seed("clubs/member", club("member", "inactive"))
    .seed("clubs/hidden", club("hidden", "inactive"))
    .seed("club_memberships/member_student", { clubId: "member", userId: "student", role: "member", status: "approved", requestedAt: 1 })
    .seed("events/e1", { clubId: "active", title: "Open", description: "details", startsAt: 10, location: "Hall", hours: 2, createdBy: "pres" })
    .seed("events/e2", { clubId: "hidden", title: "Secret", description: "details", startsAt: 20, location: "Hall", createdBy: "pres" })
    .seed("events/e3", { clubId: "member", title: "Mine", description: "details", startsAt: 30, location: "Hall", createdBy: "pres" });
}
const student = { uid: "student", role: "student" as const, name: "S", email: "s@example.edu" };
const admin = { uid: "root", role: "admin" as const, name: "A", email: "a@example.edu" };

describe("discovery data exposure", () => {
  it("hides inactive clubs and contact data from non-members", async () => {
    const db = seed();
    const clubs = await listVisibleClubs(asFirestore(db), student);
    expect(clubs.map((c) => c.id)).toEqual(["active", "member"]);
    expect(clubs[0]).toMatchObject({ presidentId: null, contact: {}, socialLinks: [], location: undefined });
    expect(clubs[1]?.contact.email).toBe("club@example.edu");
    expect(await getVisibleClub(asFirestore(db), student, "hidden")).toBeNull();
    expect((await listVisibleClubs(asFirestore(db), admin)).map((c) => c.id)).toEqual(["active", "hidden", "member"]);
  });

  it("redacts event details for non-members and hides inactive-club events", async () => {
    const events = await listVisibleEvents(asFirestore(seed()), student);
    expect(events.map((e) => e.id)).toEqual(["e1", "e3"]);
    expect(events[0]).toMatchObject({ description: "", location: undefined, hours: undefined, createdBy: "" });
    expect(events[1]).toMatchObject({ description: "details", location: "Hall" });
  });
});
