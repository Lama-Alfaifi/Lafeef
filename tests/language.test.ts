import { describe, expect, it } from "vitest";
import { parseAiLanguage, withLanguage } from "@/lib/ai/language";
import { assessmentNewMessage, newRecommendationsMessage, reportReadyMessage } from "@/utils/notifyMessages";

describe("ai language", () => {
  it("falls back to English for anything but 'ar'", () => {
    expect(parseAiLanguage("ar")).toBe("ar");
    for (const v of [undefined, null, "", "fr", "AR", 5]) expect(parseAiLanguage(v)).toBe("en");
  });

  it("leaves English prompts untouched", () => {
    expect(withLanguage("SYSTEM", "en")).toBe("SYSTEM");
  });

  it("appends an Arabic instruction that protects keys and enums", () => {
    const s = withLanguage("SYSTEM", "ar");
    expect(s.startsWith("SYSTEM")).toBe(true);
    expect(s).toContain("Arabic");
    expect(s).toContain("metricKey");
    expect(s).toContain("evidenceType");
  });
});

describe("notification messages", () => {
  it("carry the club name in both languages", () => {
    expect(assessmentNewMessage("en", "Chess").body).toContain("Chess");
    expect(assessmentNewMessage("ar", "Chess").body).toContain("Chess");
    expect(reportReadyMessage("ar", "Chess", "2026-W41").body).toContain("2026-W41");
  });

  it("writes Arabic text for ar", () => {
    expect(newRecommendationsMessage("ar", 3).body).toContain("3");
    expect(/[\u0600-\u06FF]/.test(newRecommendationsMessage("ar", 3).title)).toBe(true);
  });
});