import { describe, expect, it } from "vitest";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";

describe("pluralize", () => {
  it("English one/other", () => {
    expect(pluralize("en", 0, PLURALS.clubs)).toBe("0 clubs");
    expect(pluralize("en", 1, PLURALS.clubs)).toBe("1 club");
    expect(pluralize("en", 2, PLURALS.clubs)).toBe("2 clubs");
  });
  it("Arabic one/two/few/many", () => {
    const f = (n: number) => pluralize("ar", n, PLURALS.events);
    expect(f(1)).toBe("فعالية واحدة");
    expect(f(2)).toBe("فعاليتان");
    expect(f(3)).toBe("3 فعاليات");
    expect(f(10)).toBe("10 فعاليات");
    expect(f(11)).toBe("11 فعالية");
    expect(f(100)).toBe("100 فعالية");
    expect(f(0)).toBe("0 فعالية");
  });
  it("fills sentences", () => {
    expect(pluralize("ar", 2, PLURALS.assessmentsWaiting)).toBe("عندك تقييمان بانتظارك.");
    expect(pluralize("en", 3, PLURALS.weeklyWaiting)).toBe("You have 3 weekly assessments waiting.");
  });
});