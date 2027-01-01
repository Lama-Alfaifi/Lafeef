import { describe, expect, it } from "vitest";
import {
  deleteExpiredResponses,
  dueSemesterEnd,
  parseRetentionDays,
  parseSemesterEndDates,
} from "@/lib/server/domain/retention";
import { FakeFirestore, asFirestore } from "./helpers/fakeFirestore";

const DAY = 24 * 60 * 60_000;
const end = Date.UTC(2027, 0, 15, 23, 59, 59, 999);

describe("response retention", () => {
  it("parses only valid configured semester dates and enforces the 30-day floor", () => {
    expect(parseSemesterEndDates("2027-01-15, 2027-02-30, junk, 2027-05-20")).toEqual([
      end,
      Date.UTC(2027, 4, 20, 23, 59, 59, 999),
    ]);
    expect(parseSemesterEndDates(undefined)).toEqual([]);
    expect(parseRetentionDays("7")).toBe(30);
    expect(parseRetentionDays("45")).toBe(45);
    expect(parseRetentionDays("junk")).toBe(30);
  });

  it("is not due before semester end plus the review period", () => {
    expect(dueSemesterEnd([end], 30, end + 29 * DAY)).toBeNull();
    expect(dueSemesterEnd([end], 30, end + 30 * DAY)).toBe(end);
  });

  it("dry-run counts only, then deletion preserves aggregates and is idempotent", async () => {
    const db = new FakeFirestore()
      .seed("assessment_responses/a_u1", { assessmentId: "a", clubId: "c", userId: "u1", answers: { q: "x" }, submittedAt: end - DAY })
      .seed("assessment_responses/a_u2", { assessmentId: "a", clubId: "c", userId: "u2", answers: { q: 5 }, submittedAt: end })
      .seed("assessment_responses/b_u1", { assessmentId: "b", clubId: "c", userId: "u1", answers: { q: 4 }, submittedAt: end + DAY })
      .seed("analytics/c_w", { clubId: "c", weekId: "2027-W02", responseCount: 2 })
      .seed("insights/i1", { clubId: "c", weekId: "2027-W02" })
      .seed("recommendations/r1", { clubId: "c", status: "completed" });
    const now = end + 30 * DAY;

    const dry = await deleteExpiredResponses(asFirestore(db), { now, dryRun: true, semesterEnds: [end] });
    expect(dry).toMatchObject({ matched: 2, deleted: 0, dryRun: true });
    expect(db.all("assessment_responses")).toHaveLength(3);

    const run = await deleteExpiredResponses(asFirestore(db), { now, semesterEnds: [end], batchSize: 1 });
    expect(run).toMatchObject({ matched: 2, deleted: 2 });
    expect(db.all("assessment_responses").map((r) => r.id)).toEqual(["b_u1"]);
    expect(db.raw("analytics/c_w")).toBeDefined();
    expect(db.raw("insights/i1")).toBeDefined();
    expect(db.raw("recommendations/r1")).toBeDefined();

    const again = await deleteExpiredResponses(asFirestore(db), { now, semesterEnds: [end] });
    expect(again).toMatchObject({ matched: 0, deleted: 0 });
    const audits = db.all("retention_runs").map((r) => r.data);
    expect(audits.map((a) => [a.dryRun, a.matched, a.deleted])).toEqual([
      [true, 2, 0],
      [false, 2, 2],
      [false, 0, 0],
    ]);
    expect(JSON.stringify(audits)).not.toContain("answers");
  });

  it("does nothing when no semester calendar is configured", async () => {
    const db = new FakeFirestore().seed("assessment_responses/a_u1", { submittedAt: 1 });
    const run = await deleteExpiredResponses(asFirestore(db), { now: end + 365 * DAY, semesterEnds: [] });
    expect(run).toMatchObject({ configured: false, matched: 0, deleted: 0 });
    expect(db.all("assessment_responses")).toHaveLength(1);
  });
});
