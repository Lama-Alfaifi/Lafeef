import { describe, expect, it } from "vitest";
import { parseHours, sumAttendedHours, validHours } from "@/lib/achievements/hours";
import { evaluateBadges } from "@/lib/achievements/badges";

describe("volunteer hours", () => {
  it("accepts only positive numbers up to 24", () => {
    expect(validHours(2)).toBe(true);
    expect(validHours(0)).toBe(false);
    expect(validHours(25)).toBe(false);
    expect(validHours(Number.NaN)).toBe(false);
  });

  it("parses Latin and Arabic digits and decimal marks; empty means none", () => {
    expect(parseHours("2.5")).toEqual({ ok: true, value: 2.5 });
    expect(parseHours("٢٫٥")).toEqual({ ok: true, value: 2.5 });
    expect(parseHours("1,5")).toEqual({ ok: true, value: 1.5 });
    expect(parseHours("  ")).toEqual({ ok: true, value: null });
    expect(parseHours("abc")).toEqual({ ok: false });
    expect(parseHours("-1")).toEqual({ ok: false });
    expect(parseHours("30")).toEqual({ ok: false });
  });

  it("sums hours only for attended events that have hours", () => {
    const events = [{ id: "a", hours: 2 }, { id: "b", hours: 1.5 }, { id: "c" }, { id: "d", hours: 4 }];
    expect(sumAttendedHours(["a", "b", "c", "gone"], events)).toBe(3.5);
    expect(sumAttendedHours([], events)).toBe(0);
  });
});

describe("badges", () => {
  const stats = { eventsAttended: 5, clubsJoined: 2, assessmentsSubmitted: 0, hours: 12 };
  const byId = Object.fromEntries(evaluateBadges(stats).map((b) => [b.id, b]));

  it("is earned exactly when the stored count reaches the threshold", () => {
    expect(byId.first_event!.earned).toBe(true);
    expect(byId.regular!.earned).toBe(true);
    expect(byId.champion!.earned).toBe(false);
    expect(byId.explorer!.earned).toBe(false);
    expect(byId.volunteer_10!.earned).toBe(true);
    expect(byId.volunteer_25!.earned).toBe(false);
  });

  it("reports honest progress capped at 100%", () => {
    expect(byId.champion!.ratio).toBeCloseTo(5 / 15);
    expect(byId.first_event!.ratio).toBe(1);
    expect(byId.voice!.ratio).toBe(0);
  });
});