import { describe, expect, it } from "vitest";
import { announcementSchema, sortAnnouncements } from "@/utils/announcements";

describe("announcementSchema", () => {
  it("accepts a valid announcement and defaults pinned to false", () => {
    const r = announcementSchema.parse({ clubId: "club1", title: "  Meeting tonight ", body: " Bring ideas " });
    expect(r).toEqual({ clubId: "club1", title: "Meeting tonight", body: "Bring ideas", pinned: false });
  });

  it("rejects short titles, empty bodies and over-long text", () => {
    const base = { clubId: "club1", title: "Hello", body: "Body" };
    expect(announcementSchema.safeParse({ ...base, title: "Hi" }).success).toBe(false);
    expect(announcementSchema.safeParse({ ...base, body: "   " }).success).toBe(false);
    expect(announcementSchema.safeParse({ ...base, body: "x".repeat(2001) }).success).toBe(false);
  });

  it("rejects club ids that could break a document path", () => {
    expect(announcementSchema.safeParse({ clubId: "a/b", title: "Hello", body: "Body" }).success).toBe(false);
  });
});

describe("sortAnnouncements", () => {
  it("puts pinned first, then newest, without mutating the input", () => {
    const input = [
      { id: "old", pinned: false, createdAt: 1 },
      { id: "new", pinned: false, createdAt: 3 },
      { id: "pin", pinned: true, createdAt: 2 },
    ];
    expect(sortAnnouncements(input).map((a) => a.id)).toEqual(["pin", "new", "old"]);
    expect(input.map((a) => a.id)).toEqual(["old", "new", "pin"]);
  });
});