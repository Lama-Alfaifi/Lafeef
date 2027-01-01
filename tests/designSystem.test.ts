import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NAV } from "@/components/layout/nav";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

/** Parse `--name: r g b;` tokens from the light theme block. */
function tokens(): Map<string, [number, number, number]> {
  const css = read("src/app/globals.css").split('\n[data-theme="dark"]')[0]!;
  const map = new Map<string, [number, number, number]>();
  for (const m of css.matchAll(/--([\w-]+):\s*(\d+)\s+(\d+)\s+(\d+);/g)) {
    map.set(m[1]!, [Number(m[2]), Number(m[3]), Number(m[4])]);
  }
  return map;
}

function contrast(a: [number, number, number], b: [number, number, number]): number {
  const lum = (rgb: [number, number, number]) => {
    const f = (c: number) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe("design system tokens", () => {
  const t = tokens();
  const white: [number, number, number] = [255, 255, 255];

  it("defines the semantic tokens", () => {
    for (const name of ["canvas", "surface", "raised", "line", "muted", "faint", "ink-900", "pine-700", "brass-700", "clay-700", "focus"]) {
      expect(t.has(name), name).toBe(true);
    }
  });

  it("text pairs meet WCAG AA (4.5:1)", () => {
    const pairs: [string, string][] = [
      ["ink-900", "canvas"], ["ink-900", "surface"], ["muted", "canvas"], ["muted", "surface"],
      ["pine-700", "pine-100"], ["brass-700", "brass-100"], ["clay-700", "clay-100"],
      ["mint-700", "mint-100"], ["sky-700", "sky-100"], ["blush-700", "blush-100"], ["peach-700", "peach-100"],
      ["canvas", "pine-900"], ["brass-200", "pine-900"],
    ];
    for (const [fg, bg] of pairs) {
      expect(contrast(t.get(fg)!, t.get(bg)!), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
    // White text on filled actions.
    for (const bg of ["pine-700", "pine-800", "clay-600", "clay-700"]) {
      expect(contrast(white, t.get(bg)!), `white on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps dark-theme variables defined for readiness", () => {
    expect(read("src/app/globals.css")).toContain('[data-theme="dark"]');
  });
});

describe("design system structure", () => {
  it("every nav route has an icon keyed by href", () => {
    const navList = read("src/components/layout/NavList.tsx");
    for (const items of Object.values(NAV)) {
      for (const item of items) expect(navList, item.href).toContain(`"${item.href}"`);
    }
  });

  it("rating questions use native radio inputs (keyboard pattern)", () => {
    const form = read("src/components/features/AssessmentForm.tsx");
    expect(form).toContain('type="radio" name={q.id}');
    expect(form).not.toContain('role="radio"');
  });

  it("charts ship a screen-reader data table", () => {
    expect(read("src/components/features/BarChart.tsx")).toContain('className="sr-only [max-width:1px] [table-layout:fixed]"');
    expect(read("src/components/features/TrendChart.tsx")).toContain('className="sr-only [max-width:1px] [table-layout:fixed]"');
  });

  it("language toggle uses an icon, not an emoji", () => {
    const toggle = read("src/components/ui/LanguageToggle.tsx");
    expect(toggle).toContain("GlobeIcon");
    expect(toggle).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  });
});

describe("semester table identity", () => {
  it("uses the formal serif display face and drops the generic sans", () => {
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain("Markazi_Text");
    expect(layout).toContain("IBM_Plex_Sans_Arabic");
    expect(layout).not.toContain("Plus_Jakarta_Sans");
  });

  it("keeps decorative template tells out of the interface", () => {
    const walk = (dir: string): string[] =>
      readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(`${dir}/${e.name}`) : /\.(tsx|css)$/.test(e.name) ? [`${dir}/${e.name}`] : [],
      );
    const banned = /rounded-arch|rounded-t-full|backdrop-blur|bg-gradient|uppercase tracking/;
    const offenders = walk("src").filter((f) => banned.test(read(f)));
    expect(offenders).toEqual([]);
  });
});
