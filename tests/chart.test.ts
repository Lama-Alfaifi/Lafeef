import { describe, expect, it } from "vitest";
import { shortWeek, truncateLabel } from "@/utils/chart";

describe("chart labels", () => {
  it("shortens ISO week ids and leaves anything else alone", () => {
    expect(shortWeek("2026-W40")).toBe("W40");
    expect(shortWeek("2026-W05")).toBe("W5");
    expect(shortWeek("Week 3")).toBe("Week 3");
  });
  it("truncates long names with an ellipsis and keeps short ones", () => {
    expect(truncateLabel("Chess")).toBe("Chess");
    expect(truncateLabel("Robotics and Embedded Systems Club", 16)).toBe("Robotics and Em…");
    expect(truncateLabel("Robotics and Embedded Systems Club", 16)).toHaveLength(16);
    expect(truncateLabel("  Art  ")).toBe("Art");
  });
});