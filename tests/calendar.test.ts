import { describe, expect, it } from "vitest";
import { dayKey, groupByDay, monthGrid, partitionByTime } from "@/utils/calendar";

describe("calendar helpers", () => {
  it("builds a Sunday-first grid with 7 cells per row", () => {
    const weeks = monthGrid(2026, 9); // October 2026 starts on a Thursday
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0]![0]!.key).toBe("2026-09-27");
    expect(weeks[0]![4]!.key).toBe("2026-10-01");
    expect(weeks[0]![4]!.inMonth).toBe(true);
    expect(weeks[0]![0]!.inMonth).toBe(false);
    expect(weeks.flat().filter((c) => c.inMonth).length).toBe(31);
  });
  it("handles a month that starts on Sunday without a leading gap", () => {
    const weeks = monthGrid(2026, 1); // February 2026 starts on a Sunday and has 28 days
    expect(weeks[0]![0]!.key).toBe("2026-02-01");
    expect(weeks.length).toBe(4);
    expect(weeks.flat().filter((c) => c.inMonth).length).toBe(28);
  });
  it("uses the local calendar day", () => {
    expect(dayKey(new Date(2026, 9, 5, 23, 59).getTime())).toBe("2026-10-05");
    expect(dayKey(new Date(2026, 0, 3))).toBe("2026-01-03");
  });
  it("groups items by day", () => {
    const a = { id: "a", t: new Date(2026, 9, 5, 9).getTime() };
    const b = { id: "b", t: new Date(2026, 9, 5, 18).getTime() };
    const c = { id: "c", t: new Date(2026, 9, 6, 9).getTime() };
    const groups = groupByDay([a, b, c], (x) => x.t);
    expect(groups.get("2026-10-05")?.map((x) => x.id)).toEqual(["a", "b"]);
    expect(groups.get("2026-10-06")?.map((x) => x.id)).toEqual(["c"]);
  });
  it("splits upcoming and past around now", () => {
    const items = [{ id: "p1", t: 10 }, { id: "u2", t: 300 }, { id: "now", t: 100 }, { id: "p2", t: 50 }, { id: "u1", t: 200 }];
    const { upcoming, past } = partitionByTime(items, (x) => x.t, 100);
    expect(upcoming.map((x) => x.id)).toEqual(["now", "u1", "u2"]);
    expect(past.map((x) => x.id)).toEqual(["p2", "p1"]);
  });
});