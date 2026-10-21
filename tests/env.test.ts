import { describe, expect, it } from "vitest";
import { parseMinResponses } from "@/lib/env";

describe("privacy threshold from the environment", () => {
  it("uses a valid whole number", () => {
    expect(parseMinResponses("5")).toBe(5);
    expect(parseMinResponses(" 8 ")).toBe(8);
    expect(parseMinResponses("3")).toBe(3);
  });
  it("falls back to the default instead of disabling the protection", () => {
    for (const bad of [undefined, "", "   ", "abc", "0", "-2", "2.5", "1e3", "NaN"]) expect(parseMinResponses(bad)).toBe(5);
  });
  it("accepts a custom fallback", () => {
    expect(parseMinResponses("x", 7)).toBe(7);
  });
});