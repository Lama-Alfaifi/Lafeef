import { describe, expect, it } from "vitest";
import { prepareComments, sanitizeFeedback } from "@/lib/ai/sanitize";

describe("feedback sanitising", () => {
  it("removes emails, phone numbers and links", () => {
    const out = sanitizeFeedback("Mail me at sara@uni.edu or call +966 555 123 456, see https://x.example/p");
    expect(out).toContain("[email]");
    expect(out).toContain("[phone]");
    expect(out).toContain("[link]");
    expect(out).not.toMatch(/sara@|555|https/);
  });
  it("masks known member names, case-insensitively, without touching other words", () => {
    const out = sanitizeFeedback("Khalid and omar were great, the meeting was Khalidiya-free", ["Khalid Alharbi", "Omar Z"]);
    expect(out).toContain("[name] and [name] were great");
    expect(out).toContain("meeting");
  });
  it("caps very long comments", () => {
    expect(sanitizeFeedback("x".repeat(900))).toHaveLength(500);
  });
  it("removes phone numbers written with Arabic-Indic and Persian digits", () => {
    const a = sanitizeFeedback("كلمني على ٠٥٥١٢٣٤٥٦٧٨ بعد المحاضرة");
    const p = sanitizeFeedback("call ۰۵۵۱۲۳۴۵۶۷۸ please");
    expect(a).toContain("[phone]");
    expect(p).toContain("[phone]");
    expect(a + p).not.toMatch(/[٠-٩۰-۹]|\d{5}/);
  });
  it("masks Arabic names despite hamza variants and attached prefixes", () => {
    const out = sanitizeFeedback("شكرا لأحمد على التنظيم وكذلك احمد كان رائع", ["أحمد الحربي"]);
    expect(out).toBe("شكرا [name] على التنظيم وكذلك [name] كان رائع");
  });
  it("strips Arabic diacritics and keeps normal Arabic text readable", () => {
    expect(sanitizeFeedback("الأَنشِطة كانت ممتازة")).toBe("الأنشطة كانت ممتازة");
  });
});

describe("prepareComments", () => {
  it("drops empty comments and keeps all others (order is shuffled)", () => {
    const out = prepareComments(["good session", "  ", "fine", "needs more time", "a@b.co"], []);
    expect(out.slice().sort()).toEqual(["[email]", "fine", "good session", "needs more time"].sort());
  });
});