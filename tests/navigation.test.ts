import { describe, expect, it } from "vitest";
import { breadcrumbsFor, isNavActive, NAV } from "@/components/layout/nav";

describe("navigation", () => {
  it("marks an item active on its page and below it, but not on look-alike prefixes", () => {
    expect(isNavActive("/clubs", "/clubs")).toBe(true);
    expect(isNavActive("/clubs", "/clubs/abc")).toBe(true);
    expect(isNavActive("/clubs", "/clubs-extra")).toBe(false);
    expect(isNavActive("/my-clubs", "/clubs")).toBe(false);
  });
  it("has no breadcrumbs on a role's landing page", () => {
    expect(breadcrumbsFor("student", "/home")).toEqual([]);
    expect(breadcrumbsFor("admin", "/admin/dashboard")).toEqual([]);
  });
  it("builds a two-level trail for a section page", () => {
    expect(breadcrumbsFor("student", "/events")).toEqual([{ label: "Home", href: "/home" }, { label: "Events", href: undefined }]);
    expect(breadcrumbsFor("president", "/president/analytics")).toEqual([{ label: "Dashboard", href: "/president/dashboard" }, { label: "Analytics", href: undefined }]);
  });
  it("labels detail pages and known sub-pages", () => {
    expect(breadcrumbsFor("student", "/clubs/Xk3fT9aQ2LmZ")).toEqual([
      { label: "Home", href: "/home" }, { label: "Explore Clubs", href: "/clubs" }, { label: "Details" },
    ]);
    expect(breadcrumbsFor("admin", "/admin/clubs/new").at(-1)).toEqual({ label: "New" });
  });
  it("every nav href is unique and role-scoped", () => {
    for (const role of ["student", "president", "admin"] as const) {
      const hrefs = NAV[role].map((i) => i.href);
      expect(new Set(hrefs).size).toBe(hrefs.length);
    }
    expect(NAV.president.every((i) => i.href.startsWith("/president/"))).toBe(true);
    expect(NAV.admin.every((i) => i.href.startsWith("/admin/"))).toBe(true);
  });
});