import { describe, expect, it } from "vitest";
import { categoryBreakdown, clubsNeedingAttention } from "@/utils/adminStats";
import type { Category, Club, WeeklyAnalytics } from "@/types";

const club = (id: string, name: string, categoryId: string, presidentId: string | null, status: Club["status"] = "active"): Club => ({
  id, name, categoryId, description: "", mission: "", goals: [], contact: {}, socialLinks: [], status, presidentId, createdAt: 0, updatedAt: 0,
});
const categories: Category[] = [{ id: "t", name: "Tech", createdAt: 0 }, { id: "a", name: "Arts", createdAt: 0 }, { id: "x", name: "Unused", createdAt: 0 }];
const clubs = [club("1", "Robotics", "t", "u1"), club("2", "Coding", "t", null), club("3", "Painting", "a", "u3"), club("4", "Old", "a", null, "inactive")];
const members = new Map([["1", 10], ["2", 0], ["3", 4]]);
const analytics = (clubId: string, responseRate: number) => ({ clubId, responseRate }) as WeeklyAnalytics;

describe("admin statistics", () => {
  it("groups clubs and members by category, skipping empty categories", () => {
    expect(categoryBreakdown(clubs, categories, members)).toEqual([
      { name: "Tech", clubs: 2, members: 10 },
      { name: "Arts", clubs: 2, members: 4 },
    ]);
  });
  it("flags active clubs with a plain, checkable reason", () => {
    const result = clubsNeedingAttention(clubs, new Set(["2"]), members, new Map([["1", analytics("1", 0.1)], ["3", analytics("3", 0.8)]]));
    expect(result).toEqual([
      { clubId: "2", clubName: "Coding", reasons: ["nomination_pending", "no_members"] },
      { clubId: "1", clubName: "Robotics", reasons: ["low_participation"] },
    ]);
  });
  it("ignores inactive clubs and clubs with no visible analytics", () => {
    expect(clubsNeedingAttention([club("4", "Old", "a", null, "inactive")], new Set(), new Map(), new Map())).toEqual([]);
    expect(clubsNeedingAttention([club("5", "Fine", "a", "u", "active")], new Set(), new Map([["5", 3]]), new Map())).toEqual([]);
  });
  it("marks a president-less club with no nomination as such", () => {
    expect(clubsNeedingAttention([club("6", "Lonely", "a", null)], new Set(), new Map([["6", 2]]), new Map())[0]!.reasons).toEqual(["no_president"]);
  });
});