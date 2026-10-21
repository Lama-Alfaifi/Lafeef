import { describe, expect, it } from "vitest";
import { filterMembers, sortMembers } from "@/utils/members";
import type { MemberRow } from "@/services/memberships";

const row = (userId: string, name: string, universityId: string | null, approvedAt: number | null): MemberRow => ({
  userId, name, universityId, status: "approved", requestedAt: 0, approvedAt,
});
const rows = [row("1", "Sara Ali", "20231", 100), row("2", "Omar Nasser", null, 300), row("3", "Aya Khaled", "20457", null)];

describe("member helpers", () => {
  it("filters by name or university ID, ignoring case and spaces", () => {
    expect(filterMembers(rows, "  omar ").map((m) => m.userId)).toEqual(["2"]);
    expect(filterMembers(rows, "2045").map((m) => m.userId)).toEqual(["3"]);
    expect(filterMembers(rows, "zzz")).toEqual([]);
    expect(filterMembers(rows, "").length).toBe(3);
  });
  it("sorts by join date (undated last) or by name, without mutating", () => {
    expect(sortMembers(rows, "joined").map((m) => m.userId)).toEqual(["2", "1", "3"]);
    expect(sortMembers(rows, "name").map((m) => m.userId)).toEqual(["3", "2", "1"]);
    expect(rows.map((m) => m.userId)).toEqual(["1", "2", "3"]);
  });
});