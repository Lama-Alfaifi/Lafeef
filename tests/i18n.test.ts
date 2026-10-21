import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/en";
import { ar } from "@/lib/i18n/ar";
import { dirOf, interpolate, translate } from "@/lib/i18n/core";

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");

describe("i18n", () => {
  it("both dictionaries have identical keys", () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
  });
  it("placeholders match between languages", () => {
    for (const k of Object.keys(en) as (keyof typeof en)[]) {
      expect(placeholders(ar[k])).toBe(placeholders(en[k]));
    }
  });
  it("no empty translations", () => {
    for (const v of Object.values(ar)) expect(v.trim().length).toBeGreaterThan(0);
  });
  it("interpolates and keeps unknown params", () => {
    expect(interpolate("Hi {name}", { name: "Sara" })).toBe("Hi Sara");
    expect(interpolate("Hi {name}", {})).toBe("Hi {name}");
  });
  it("translates and sets direction", () => {
    expect(translate("ar", "common.login")).toBe("تسجيل الدخول");
    expect(dirOf("ar")).toBe("rtl");
    expect(dirOf("en")).toBe("ltr");
  });
});