import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ar } from "@/lib/i18n/ar";
import { en } from "@/lib/i18n/en";

const root = new URL("..", import.meta.url).pathname;
const read = (p: string) => readFileSync(join(root, p), "utf8");

function sourceFiles(dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx|css)$/.test(e.name) ? [p] : [];
  });
}

const PRESIDENT = [
  "dashboard", "members", "requests", "events", "hours", "announcements",
  "activities", "assessments", "analytics", "insights", "recommendations",
  "settings", "notifications", "profile",
];
const ADMIN = [
  "dashboard", "clubs", "users", "categories", "events",
  "analytics", "reports", "notifications", "settings",
];
const presidentPage = (r: string) => `src/app/(president)/president/${r}/page.tsx`;
const adminPage = (r: string) => `src/app/(admin)/admin/${r}/page.tsx`;

describe("Phase 6B legacy styling purge", () => {
  it("no legacy ad-hoc classes remain anywhere in src", () => {
    const legacy =
      /\bbg-white\b|\b(?:text|bg|border|ring|divide)-slate-\d|\brounded-3xl\b|\bfont-black\b|-(?:brand|coral|sun|cream|mist|lilac|peri)-\d/;
    const offenders = sourceFiles("src").filter((f) => legacy.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it("legacy palette aliases are gone from the Tailwind config", () => {
    const config = read("tailwind.config.ts");
    for (const name of ["brand:", "coral:", "sun:", "cream:", "mist:", "lilac:", "peri:"]) {
      expect(config, name).not.toContain(name);
    }
  });

  it("chart colours come from the design palette, not ad-hoc hexes", () => {
    const offenders = sourceFiles("src").filter((f) =>
      /#(?:059669|2563eb|7c3aed)\b/i.test(read(f)),
    );
    expect(offenders).toEqual([]);
  });
});

describe("Phase 6B president/admin coverage", () => {
  it("every president and admin route exists", () => {
    for (const r of PRESIDENT) expect(existsSync(join(root, presidentPage(r))), r).toBe(true);
    for (const r of ADMIN) expect(existsSync(join(root, adminPage(r))), r).toBe(true);
  });

  it("every route renders a PageHeader directly or via its shared view/manager", () => {
    const viaShared: Record<string, string> = {
      "president/events": "ItemsManager",
      "president/activities": "ItemsManager",
      "president/notifications": "NotificationsView",
      "president/profile": "ProfileView",
      "admin/notifications": "NotificationsView",
    };
    for (const r of PRESIDENT) {
      const src = read(presidentPage(r));
      const shared = viaShared[`president/${r}`];
      expect(shared ? src.includes(shared) : src.includes("PageHeader"), `president/${r}`).toBe(true);
    }
    for (const r of ADMIN) {
      const src = read(adminPage(r));
      const shared = viaShared[`admin/${r}`];
      expect(shared ? src.includes(shared) : src.includes("PageHeader"), `admin/${r}`).toBe(true);
    }
    // The shared views/manager carry the header themselves.
    for (const f of [
      "src/components/features/ItemsManager.tsx",
      "src/components/features/NotificationsView.tsx",
      "src/components/features/ProfileView.tsx",
    ]) {
      expect(read(f), f).toContain("PageHeader");
    }
  });

  it("list pages caption their tables and filter through FilterBar", () => {
    const captioned = [
      presidentPage("members"), presidentPage("requests"), presidentPage("hours"),
      presidentPage("analytics"), adminPage("dashboard"), adminPage("clubs"),
      adminPage("users"), adminPage("categories"), adminPage("events"),
      adminPage("analytics"), adminPage("reports"), adminPage("settings"),
      "src/components/features/items/ItemsTable.tsx",
    ];
    for (const f of captioned) expect(read(f), f).toContain("caption");
    const filtered = [
      presidentPage("members"), presidentPage("insights"),
      adminPage("clubs"), adminPage("users"), adminPage("events"), adminPage("analytics"),
      "src/components/features/ItemsManager.tsx",
    ];
    for (const f of filtered) expect(read(f), f).toContain("FilterBar");
  });

  it("suppressed analytics use the below-threshold empty variant", () => {
    for (const f of [
      presidentPage("dashboard"), presidentPage("insights"),
      presidentPage("analytics"), adminPage("analytics"),
    ]) {
      expect(read(f), f).toContain('variant="below-threshold"');
    }
  });

  it("no page or component imports Firestore directly (services only)", () => {
    const offenders = [...sourceFiles("src/app"), ...sourceFiles("src/components")]
      .filter((f) => /from\s+["']firebase\//.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it("mixed managers are split into container + presentation", () => {
    for (const f of [
      "src/components/features/items/ItemForm.tsx",
      "src/components/features/items/ItemsTable.tsx",
      "src/components/features/items/ScannerPanel.tsx",
      "src/components/features/announcements/AnnouncementForm.tsx",
      "src/components/features/announcements/AnnouncementList.tsx",
      "src/components/features/admin/AssignPresidentModal.tsx",
    ]) {
      expect(existsSync(join(root, f)), f).toBe(true);
    }
    expect(read("src/components/features/ItemsManager.tsx")).toContain("ScannerPanel");
    expect(read("src/components/features/AnnouncementsManager.tsx")).toContain("AnnouncementList");
  });

  it("new Phase 6B copy exists in both locales", () => {
    for (const key of ["ui.filters", "privacy.below.title", "privacy.below.desc"] as const) {
      expect(en[key].length, key).toBeGreaterThan(0);
      expect(ar[key].length, key).toBeGreaterThan(0);
      expect(ar[key]).not.toBe(en[key]);
    }
  });
});
