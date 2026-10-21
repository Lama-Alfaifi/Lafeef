import { describe, expect, it } from "vitest";
import { filterClubs } from "@/utils/clubs";
import type { Club } from "@/types";

const club = (id: string, name: string, categoryId: string, description: string, createdAt: number): Club => ({
  id, name, categoryId, description, mission: "", goals: [], contact: {}, socialLinks: [],
  status: "active", presidentId: null, createdAt, updatedAt: createdAt,
});
const clubs = [
  club("1", "Robotics", "tech", "Build robots", 300),
  club("2", "Chess", "games", "Weekly tournaments", 100),
  club("3", "Art Studio", "arts", "Painting and robots in art", 200),
];
const names = new Map([["tech", "Technology"], ["games", "Games"], ["arts", "Arts"]]);
const ids = (r: Club[]) => r.map((c) => c.id);

describe("filterClubs", () => {
  it("sorts by name or newest", () => {
    expect(ids(filterClubs(clubs, { query: "", categoryId: "", sort: "name" }, names))).toEqual(["3", "2", "1"]);
    expect(ids(filterClubs(clubs, { query: "", categoryId: "", sort: "newest" }, names))).toEqual(["1", "3", "2"]);
  });
  it("searches name, description and category name, case-insensitively", () => {
    expect(ids(filterClubs(clubs, { query: "ROBOT", categoryId: "", sort: "name" }, names))).toEqual(["3", "1"]);
    expect(ids(filterClubs(clubs, { query: "technology", categoryId: "", sort: "name" }, names))).toEqual(["1"]);
    expect(filterClubs(clubs, { query: "zzz", categoryId: "", sort: "name" }, names)).toEqual([]);
  });
  it("combines category and search, and does not mutate the input", () => {
    expect(ids(filterClubs(clubs, { query: "robot", categoryId: "arts", sort: "name" }, names))).toEqual(["3"]);
    expect(clubs.map((c) => c.id)).toEqual(["1", "2", "3"]);
  });
});