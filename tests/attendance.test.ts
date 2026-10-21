import { describe, expect, it } from "vitest";
import { summarizeAttendance } from "@/lib/analytics/attendance";

const HOUR = 3_600_000;
const NOW = 1_800_000_000_000;
const finished = (id: string) => ({ id, startsAt: NOW - 10 * HOUR });

describe("summarizeAttendance", () => {
  it("returns a null rate when there is nothing to measure", () => {
    expect(summarizeAttendance([], {}, NOW)).toEqual({ eventsMeasured: 0, rsvps: 0, attended: 0, rate: null });
    expect(summarizeAttendance([finished("a")], {}, NOW).rate).toBeNull();
  });

  it("sums finished events and computes the rate", () => {
    const r = summarizeAttendance(
      [finished("a"), finished("b")],
      { a: { rsvps: 10, attended: 8 }, b: { rsvps: 10, attended: 4 } },
      NOW,
    );
    expect(r).toEqual({ eventsMeasured: 2, rsvps: 20, attended: 12, rate: 0.6 });
  });

  it("ignores events that are upcoming or still running", () => {
    const r = summarizeAttendance(
      [finished("a"), { id: "running", startsAt: NOW - HOUR }, { id: "future", startsAt: NOW + 5 * HOUR }],
      { a: { rsvps: 4, attended: 2 }, running: { rsvps: 10, attended: 0 }, future: { rsvps: 10, attended: 0 } },
      NOW,
    );
    expect(r.eventsMeasured).toBe(1);
    expect(r.rate).toBe(0.5);
  });

  it("ignores events without RSVPs and never exceeds 100%", () => {
    const r = summarizeAttendance(
      [finished("a"), finished("b")],
      { a: { rsvps: 0, attended: 0 }, b: { rsvps: 2, attended: 5 } },
      NOW,
    );
    expect(r).toEqual({ eventsMeasured: 1, rsvps: 2, attended: 2, rate: 1 });
  });
});