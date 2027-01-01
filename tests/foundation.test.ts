import { describe, expect, it } from "vitest";
import { ApiError, GENERIC_ERROR, toUserMessage } from "@/lib/errors";
import { cn, formatPercent, formatScore, initials } from "@/utils/format";
import { fromLocalInput, isSafeUrl, parseSocialLinks, socialLinksToText, toLocalInput } from "@/utils/links";
import { pageCountFor, pageWindow, paginate } from "@/utils/paginate";
import { recommendClubs } from "@/utils/recommend";
import type { Category, Club } from "@/types";

describe("pagination", () => {
  const items = Array.from({ length: 25 }, (_, i) => i + 1);
  it("slices pages and clamps out-of-range pages", () => {
    expect(paginate(items, 1, 10)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(paginate(items, 3, 10)).toEqual([21, 22, 23, 24, 25]);
    expect(paginate(items, 99, 10)).toEqual([21, 22, 23, 24, 25]);
    expect(paginate(items, 0, 10)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(paginate([], 1, 10)).toEqual([]);
  });
  it("counts pages (at least one)", () => {
    expect(pageCountFor(0, 10)).toBe(1);
    expect(pageCountFor(25, 10)).toBe(3);
    expect(pageCountFor(30, 10)).toBe(3);
  });
  it("builds a compact window with gaps", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(5, 20)).toEqual([1, null, 4, 5, 6, null, 20]);
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5]); // a single-page gap is filled, not hidden
    expect(pageWindow(10, 10)).toEqual([1, null, 9, 10]);
  });
});

describe("user-safe error messages", () => {
  it("passes through our own API messages", () => {
    expect(toUserMessage(new ApiError("You do not manage this club", 403))).toBe("You do not manage this club");
  });
  it("maps Firestore codes, with or without the firestore/ prefix", () => {
    expect(toUserMessage({ code: "permission-denied", message: "Missing or insufficient permissions." })).toMatch(/permission/);
    expect(toUserMessage({ code: "firestore/unavailable" })).toMatch(/unreachable/);
  });
  it("maps auth codes", () => {
    expect(toUserMessage({ code: "auth/invalid-credential" })).toBe("Incorrect email or password.");
  });
  it("never leaks raw runtime or Firebase text", () => {
    const msg = toUserMessage(new Error("INTERNAL ASSERTION FAILED: secret detail"));
    expect(msg).toBe(GENERIC_ERROR);
    expect(msg).not.toMatch(/INTERNAL|secret/);
    expect(toUserMessage({ code: "weird/unknown", message: "FirebaseError: raw" })).toBe(GENERIC_ERROR);
    expect(toUserMessage("a string")).toBe(GENERIC_ERROR);
    expect(toUserMessage(null)).toBe(GENERIC_ERROR);
  });
  it("recognises network failures but not arbitrary TypeErrors", () => {
    expect(toUserMessage(new TypeError("Failed to fetch"))).toMatch(/Network/);
    expect(toUserMessage(new TypeError("x is undefined"))).toBe(GENERIC_ERROR);
  });
});

describe("formatting helpers", () => {
  it("formats scores and percentages", () => {
    expect(formatScore(3.84)).toBe("\u200e3.8 / 5\u200e"); // LRM-isolated for RTL
    expect(formatScore(null)).toBe("—");
    expect(formatPercent(0.456)).toBe("46%");
    expect(formatPercent(undefined)).toBe("—");
  });
  it("builds initials and class names", () => {
    expect(initials("Ahmed Ali Hassan")).toBe("AA");
    expect(initials("  ")).toBe("");
    expect(cn("a", false, null, undefined, "b")).toBe("a b");
  });
});

describe("links and dates", () => {
  it("only accepts http(s) URLs", () => {
    expect(isSafeUrl("https://example.com/club")).toBe(true);
    expect(isSafeUrl("http://example.com")).toBe(true);
    expect(isSafeUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeUrl("data:text/html,<script>")).toBe(false);
    expect(isSafeUrl("not a url")).toBe(false);
  });
  it("parses social links and drops unsafe ones", () => {
    const parsed = parseSocialLinks("Instagram https://instagram.com/club\nBad javascript:alert(1)\n\nhttps://example.com");
    expect(parsed).toEqual([
      { platform: "Instagram", url: "https://instagram.com/club" },
      { platform: "Link", url: "https://example.com" },
    ]);
    expect(socialLinksToText(parsed)).toBe("Instagram https://instagram.com/club\nLink https://example.com");
  });
  it("round-trips datetime-local values (to the minute)", () => {
    const ms = new Date(2026, 9, 5, 14, 30).getTime();
    expect(fromLocalInput(toLocalInput(ms))).toBe(ms);
  });
});

describe("club recommendations", () => {
  const club = (id: string, name: string, description: string, status: Club["status"] = "active"): Club => ({
    id, name, categoryId: "tech", description, mission: "", goals: [], contact: {}, socialLinks: [],
    status, presidentId: null, createdAt: 0, updatedAt: 0,
  });
  const categories: Category[] = [{ id: "tech", name: "Technology", createdAt: 0 }];
  const clubs = [
    club("a", "Programming Club", "Workshops and projects"),
    club("b", "Photography Club", "Cameras and exhibitions"),
    club("c", "Old Coders", "programming for veterans", "inactive"),
  ];
  it("matches interests against name, category and description", () => {
    expect(recommendClubs(clubs, categories, ["Programming"], new Set()).map((c) => c.id)).toEqual(["a"]);
    expect(recommendClubs(clubs, categories, ["technology"], new Set()).map((c) => c.id)).toEqual(["a", "b"]);
  });
  it("skips excluded and inactive clubs, and returns nothing without interests", () => {
    expect(recommendClubs(clubs, categories, ["programming"], new Set(["a"]))).toEqual([]);
    expect(recommendClubs(clubs, categories, [], new Set())).toEqual([]);
  });
});
