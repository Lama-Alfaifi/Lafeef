import { describe, expect, it } from "vitest";
import { NAV } from "@/components/layout/nav";
import { translate } from "@/lib/i18n/core";
import { NAV_LABEL_KEYS } from "@/lib/i18n/navLabels";

describe("navigation labels", () => {
  it("every menu label has a translation key", () => {
    for (const items of Object.values(NAV)) {
      for (const item of items) expect(NAV_LABEL_KEYS[item.label], item.label).toBeDefined();
    }
  });

  it("every key has a real Arabic translation (different from English)", () => {
    for (const [label, key] of Object.entries(NAV_LABEL_KEYS)) {
      expect(translate("ar", key), label).not.toBe(translate("en", key));
    }
  });
});