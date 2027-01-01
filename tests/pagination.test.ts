import { describe, expect, it } from "vitest";
import {
  PaginationError, chunk, clampLimit, collectPages, decodeCursor, encodeCursor,
  pageRequestFromParams,
} from "@/lib/pagination";
import { announcementFeedPage, listClubAnnouncementsPage } from "@/lib/server/domain/announcements";
import { listVisibleClubsPage, listVisibleEventsPage } from "@/lib/server/domain/discovery";
import { FakeFirestore, asFirestore } from "./helpers/fakeFirestore";

const student = { uid: "student", role: "student" as const, name: "S", email: "s@example.edu" };
const club = (name: string) => ({
  name, categoryId: "cat", description: "d", mission: "m", goals: [],
  contact: {}, socialLinks: [], status: "active", presidentId: "pres",
  createdAt: 1, updatedAt: 1,
});

describe("pagination contract", () => {
  it("clamps limits and round-trips unicode cursors", () => {
    expect(clampLimit("9999")).toBe(100);
    expect(clampLimit("0")).toBe(1);
    expect(clampLimit("nope")).toBe(50);
    const cursor = { v: ["نادي الفن", 42, true], id: "abc" };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it("rejects malformed cursors instead of restarting silently", () => {
    expect(() => decodeCursor("not a cursor!!")).toThrow(PaginationError);
    expect(() => pageRequestFromParams(new URLSearchParams("cursor=%%%"))).toThrow(PaginationError);
    expect(pageRequestFromParams(new URLSearchParams("limit=500"))).toEqual({ limit: 100, cursor: null });
  });

  it("chunks for Firestore in/batch limits", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 30)).toEqual([]);
  });

  it("collectPages follows cursors and refuses silent truncation", async () => {
    const pages = [
      { items: [1, 2], nextCursor: "a", hasMore: true, limit: 2 },
      { items: [3], nextCursor: null, hasMore: false, limit: 2 },
    ];
    let i = 0;
    await expect(collectPages(async () => pages[i++]!)).resolves.toEqual([1, 2, 3]);
    await expect(collectPages(async () => pages[0]!, { maxItems: 3 })).rejects.toThrow(PaginationError);
  });
});

describe("server cursor pagination", () => {
  it("pages clubs stably across equal names without repeats or gaps", async () => {
    const db = new FakeFirestore();
    for (let i = 0; i < 7; i++) db.seed(`clubs/c${i}`, club(i % 2 ? "Beta" : "Alpha"));
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let guard = 0; guard < 10; guard++) {
      const page = await listVisibleClubsPage(asFirestore(db), student, { limit: 3, cursor });
      seen.push(...page.items.map((c) => c.id));
      if (!page.hasMore) break;
      cursor = page.nextCursor;
    }
    expect(seen).toHaveLength(7);
    expect(new Set(seen).size).toBe(7);
    expect(seen.slice(0, 4)).toEqual(["c0", "c2", "c4", "c6"]); // Alpha first, id tie-break
  });

  it("pages events by start time and keeps redaction per page", async () => {
    const db = new FakeFirestore().seed("clubs/a", club("A"));
    for (let i = 0; i < 5; i++) {
      db.seed(`events/e${i}`, {
        clubId: "a", title: `E${i}`, description: "secret", startsAt: 100 - i * 10,
        location: "Hall", hours: 2, createdBy: "pres",
      });
    }
    const first = await listVisibleEventsPage(asFirestore(db), student, { limit: 2 });
    expect(first.items.map((e) => e.id)).toEqual(["e4", "e3"]);
    expect(first.items[0]).toMatchObject({ description: "", location: undefined });
    const second = await listVisibleEventsPage(asFirestore(db), student, { limit: 2, cursor: first.nextCursor });
    expect(second.items.map((e) => e.id)).toEqual(["e2", "e1"]);
    expect(second.hasMore).toBe(true);
  });

  it("announcement feed works beyond 30 clubs and pages across chunks", async () => {
    const db = new FakeFirestore();
    for (let i = 0; i < 45; i++) {
      const clubId = `club${String(i).padStart(2, "0")}`;
      db.seed(`clubs/${clubId}`, club(`Club ${i}`));
      db.seed(`club_memberships/${clubId}_student`, {
        clubId, userId: "student", role: "member", status: "approved", requestedAt: i,
      });
      db.seed(`announcements/a${i}`, {
        clubId, title: `News ${i}`, body: "b", pinned: i === 44,
        createdBy: "pres", createdAt: 1000 + i,
      });
    }
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let guard = 0; guard < 10; guard++) {
      const page = await announcementFeedPage(asFirestore(db), "student", { limit: 20, cursor });
      seen.push(...page.items.map((a) => a.id));
      if (!page.hasMore) break;
      cursor = page.nextCursor;
    }
    expect(seen).toHaveLength(45);
    expect(new Set(seen).size).toBe(45);
    expect(seen[0]).toBe("a44"); // pinned first, from the second `in` chunk
    expect(seen).toContain("a0");
  });

  it("club announcements page pinned-first", async () => {
    const db = new FakeFirestore()
      .seed("announcements/old-pinned", { clubId: "a", title: "P", body: "b", pinned: true, createdBy: "p", createdAt: 1 })
      .seed("announcements/new", { clubId: "a", title: "N", body: "b", pinned: false, createdBy: "p", createdAt: 99 })
      .seed("announcements/other", { clubId: "b", title: "O", body: "b", pinned: true, createdBy: "p", createdAt: 100 });
    const page = await listClubAnnouncementsPage(asFirestore(db), "a", { limit: 10 });
    expect(page.items.map((a) => a.id)).toEqual(["old-pinned", "new"]);
    expect(page.hasMore).toBe(false);
  });
});
