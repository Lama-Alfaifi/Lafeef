import { describe, expect, it, vi } from "vitest";
import {
  COLLECTION_SCHEMAS, assertValidDoc, parseFirestoreDoc, parseFirestoreDocs,
} from "@/lib/data/schemas";
import type { Club, Recommendation, WeeklyAnalytics } from "@/types";

describe("Firestore runtime schemas", () => {
  it("parses valid docs and applies legacy defaults", () => {
    const club = parseFirestoreDoc<Club>("clubs", COLLECTION_SCHEMAS.clubs, "c1", {
      name: "Robotics", categoryId: "cat1", status: "active", presidentId: null,
      createdAt: 1, updatedAt: 2,
    });
    expect(club).toMatchObject({ id: "c1", goals: [], contact: {}, socialLinks: [], description: "" });
  });

  it("skips invalid legacy docs instead of crashing, logging only paths", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const rows = parseFirestoreDocs<WeeklyAnalytics>(
      "analytics", COLLECTION_SCHEMAS.analytics,
      [
        { id: "ok", data: {
          clubId: "c1", weekId: "2026-W40", responseCount: 6, eligibleMembers: 10,
          responseRate: 0.6, overallSatisfaction: 4, belowThreshold: false, computedAt: 1,
          metrics: [], trends: {},
        } },
        { id: "bad-role", data: { clubId: "c1", weekId: "not-a-week" } },
        { id: "bad-score", data: {
          clubId: "c1", weekId: "2026-W40", responseCount: 6, eligibleMembers: 10,
          responseRate: 0.6, overallSatisfaction: 99, belowThreshold: false, computedAt: 1,
        } },
        { id: "null-doc", data: null },
      ],
    );
    expect(rows.map((r) => r.id)).toEqual(["ok"]);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(String(warn.mock.calls[0]![0])).toContain("invalid_firestore_doc");
    warn.mockRestore();
  });

  it("rejects invalid roles and statuses", () => {
    expect(parseFirestoreDoc("users", COLLECTION_SCHEMAS.users, "u1", {
      uid: "u1", name: "S", email: "s@example.edu", role: "superadmin", createdAt: 1,
    })).toBeNull();
    expect(parseFirestoreDoc<Recommendation>(
      "recommendations", COLLECTION_SCHEMAS.recommendations, "r1", {
        clubId: "c1", insightId: "i1", problem: "p", evidence: "e",
        recommendation: "r", expectedGoal: "g", status: "done", createdAt: 1, updatedAt: 1,
      },
    )).toBeNull();
  });

  it("validates write paths", () => {
    expect(() => assertValidDoc("analytics", COLLECTION_SCHEMAS.analytics, "c1_2026-W40", {
      clubId: "c1", weekId: "2026-W40", responseCount: 6, eligibleMembers: 10,
      responseRate: 0.6, overallSatisfaction: 4, belowThreshold: false, computedAt: 1,
      metrics: [], choiceResults: [], trends: {},
    })).not.toThrow();
    expect(() => assertValidDoc("analytics", COLLECTION_SCHEMAS.analytics, "x", {
      clubId: "c1", weekId: "2026-W99",
    })).toThrow(/Invalid analytics document/);
  });
});
