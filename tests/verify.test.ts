import { describe, expect, it } from "vitest";
import { isAreaSupported, isStrengthSupported } from "@/lib/ai/verify";
import type { MetricValue } from "@/types";
 
const metric = (metricKey: string, average: number): MetricValue => ({
  metricKey, label: metricKey, average, responseCount: 10, distribution: {},
});
const metrics = [metric("high", 4.5), metric("low", 2.5), metric("mid", 3.5), metric("fading", 4.2)];
const trends = {
  high: { change: 0.1, direction: "stable" as const },
  low: { change: 0, direction: "stable" as const },
  mid: { change: -0.5, direction: "declining" as const },
  fading: { change: -0.6, direction: "declining" as const },
};
 
describe("AI evidence verification", () => {
  it("accepts a strength only for a high, non-declining metric", () => {
    expect(isStrengthSupported({ metricKeys: ["high"] }, metrics, trends)).toBe(true);
    expect(isStrengthSupported({ metricKeys: ["mid"] }, metrics, trends)).toBe(false);
    expect(isStrengthSupported({ metricKeys: ["fading"] }, metrics, trends)).toBe(false);
    expect(isStrengthSupported({ metricKeys: ["unknown"] }, metrics, trends)).toBe(false);
  });
  it("requires the claimed evidence type for improvement areas", () => {
    expect(isAreaSupported({ metricKeys: ["low"], evidenceType: "low_score" }, metrics, trends, false)).toBe(true);
    expect(isAreaSupported({ metricKeys: ["high"], evidenceType: "low_score" }, metrics, trends, false)).toBe(false);
    expect(isAreaSupported({ metricKeys: ["mid"], evidenceType: "declining_trend" }, metrics, trends, false)).toBe(true);
    expect(isAreaSupported({ metricKeys: ["low"], evidenceType: "declining_trend" }, metrics, trends, false)).toBe(false);
  });
  it("accepts any weakness reason when no type is claimed, and none for healthy metrics", () => {
    expect(isAreaSupported({ metricKeys: ["low"] }, metrics, trends, false)).toBe(true);
    expect(isAreaSupported({ metricKeys: ["high"] }, metrics, trends, false)).toBe(false);
  });
  it("repeated feedback needs real themes", () => {
    expect(isAreaSupported({ metricKeys: [], evidenceType: "repeated_feedback" }, metrics, trends, true)).toBe(true);
    expect(isAreaSupported({ metricKeys: [], evidenceType: "repeated_feedback" }, metrics, trends, false)).toBe(false);
  });
});
 