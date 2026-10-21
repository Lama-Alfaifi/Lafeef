import { describe, expect, it } from "vitest";
import { improvementLabel, improvementMessage } from "@/utils/recommendations";

describe("improvement message language", () => {
  it("defaults to English", () => {
    expect(improvementMessage("Engagement", 3, 3.8).body).toBe(improvementMessage("Engagement", 3, 3.8, "en").body);
  });
  it("writes Arabic without claiming a cause", () => {
    const m = improvementMessage("Engagement", 3, 3.8, "ar");
    expect(m.title).toBe("نتيجة توصية متاحة");
    expect(m.body).toBe("ارتفعت الدرجة بعد تنفيذ التوصية: Engagement انتقل من 3.0 إلى 3.8 (+0.8). قد تكون عوامل أخرى ساهمت أيضاً.");
    expect(m.body).not.toMatch(/بسبب|بفضل|نتيجة لـ/);
  });
  it("labels every direction in Arabic", () => {
    expect(improvementLabel("improving", "ar")).toContain("ارتفعت");
    expect(improvementLabel("declining", "ar")).toContain("انخفضت");
    expect(improvementLabel("stable", "ar")).toContain("مستقرة");
  });
});