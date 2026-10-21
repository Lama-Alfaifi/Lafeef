import { describe, expect, it } from "vitest";
import { perClubTotals, summarizeAchievements } from "@/lib/achievements/summary";

const events = [{ id: "e1", hours: 2 }, { id: "e2", hours: 1.5 }, { id: "e3" }, { id: "e4", hours: 3 }];
const attendance = [
  { eventId: "e1", clubId: "A" }, { eventId: "e2", clubId: "A" }, { eventId: "e3", clubId: "B" }, { eventId: "e4", clubId: "B" },
  { eventId: "e1", clubId: "A" }, // duplicate record must not count twice
];

describe("achievement summary", () => {
  it("counts each event once and adds hours only where they are set", () => {
    expect(perClubTotals(attendance, events)).toEqual([
      { clubId: "B", events: 2, hours: 3 },
      { clubId: "A", events: 2, hours: 3.5 },
    ].sort((a, b) => b.hours - a.hours));
  });

  it("builds badge stats from stored records only", () => {
    const { stats } = summarizeAchievements({
      attendance, events,
      memberships: [{ status: "approved" }, { status: "pending" }, { status: "approved" }],
      responses: [{}, {}],
    });
    expect(stats).toEqual({ eventsAttended: 4, clubsJoined: 2, assessmentsSubmitted: 2, hours: 6.5 });
  });

  it("is all zeros without any records", () => {
    const { stats, perClub } = summarizeAchievements({ attendance: [], events: [], memberships: [], responses: [] });
    expect(stats).toEqual({ eventsAttended: 0, clubsJoined: 0, assessmentsSubmitted: 0, hours: 0 });
    expect(perClub).toEqual([]);
  });
});