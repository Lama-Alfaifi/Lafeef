import { describe, expect, it } from "vitest";
import {
  isDuplicateRecommendation, recommendationSimilarity,
} from "@/utils/recommendationDedupe";
import { verifyGeneratedAssessment } from "@/lib/ai/verify";
import type { GeneratedAssessment } from "@/lib/ai/schemas";

describe("recommendation dedupe", () => {
  it("catches reworded duplicates across weeks via synonyms and stemming", () => {
    const existing = [{
      recommendation: "Send a weekly reminder message to all members before each meeting",
      metricKey: "communication", status: "completed",
    }];
    expect(isDuplicateRecommendation(
      { recommendation: "Notify students with a reminder before every session", metricKey: "communication" },
      existing,
    )).toBe(true);
    expect(recommendationSimilarity(existing[0]!.recommendation, existing[0]!.recommendation)).toBe(1);
  });
  it("allows a genuinely different action on the same metric", () => {
    const existing = [{
      recommendation: "Send a weekly reminder message to all members before each meeting",
      metricKey: "communication", status: "in_progress",
    }];
    expect(isDuplicateRecommendation(
      { recommendation: "Publish a shared calendar of room bookings and office hours", metricKey: "communication" },
      existing,
    )).toBe(false);
  });
  it("dismissed recommendations do not block re-proposal", () => {
    const text = "Run a hands-on workshop at the start of each session";
    expect(isDuplicateRecommendation(
      { recommendation: text },
      [{ recommendation: text, status: "dismissed" }],
    )).toBe(false);
    expect(isDuplicateRecommendation(
      { recommendation: text },
      [{ recommendation: text, status: "not_started" }],
    )).toBe(true);
  });
  it("normalizes Arabic spelling variants", () => {
    expect(isDuplicateRecommendation(
      { recommendation: "إرسال تذكير للأعضاء قبل كل اجتماع أسبوعي" },
      [{ recommendation: "ارسال تنبيه للاعضاء قبل كل لقاء", status: "in_progress" }],
    )).toBe(true);
  });
});

const q = (
  type: "rating" | "multiple_choice" | "short_answer",
  text: string,
  metricKey?: string,
  extra: Record<string, unknown> = {},
) => ({ type, text, metricKey, required: type !== "short_answer", ...extra }) as GeneratedAssessment["questions"][number];

const assessment = (questions: GeneratedAssessment["questions"]): GeneratedAssessment => ({ questions });
const reason = "New topic not covered by earlier metrics.";

describe("generated assessment methodology checks", () => {
  const existing = ["overall_satisfaction", "engagement", "communication", "organization"];
  it("accepts reuse plus one justified new key and the focus metric", () => {
    const out = assessment([
      q("rating", "How satisfied are you overall this week?", "overall_satisfaction"),
      q("rating", "How engaging were the activities?", "engagement"),
      q("rating", "How clear was club communication?", "communication"),
      q("rating", "How well were meetings organized?", "organization"),
      q("multiple_choice", "Which format helped you learn most?", "preferred_format",
        { options: ["Workshop", "Lecture"], newMetricReason: reason }),
      q("short_answer", "What should we change next week?"),
    ]);
    expect(verifyGeneratedAssessment(out, {
      focusMetricKeys: ["engagement"], existingMetricKeys: existing, language: "en",
    })).toEqual([]);
  });
  it("rejects unjustified new keys and broken continuity", () => {
    const out = assessment([
      q("rating", "How satisfied are you overall this week?", "overall_satisfaction"),
      q("rating", "How was the venue quality?", "venue_quality"),
      q("rating", "How was the food quality?", "food_quality", { newMetricReason: reason }),
      q("rating", "How was the parking situation?", "parking", { newMetricReason: reason }),
      q("multiple_choice", "Which format helped most?", "preferred_format",
        { options: ["Workshop", "Lecture"], newMetricReason: reason }),
    ]);
    const problems = verifyGeneratedAssessment(out, { existingMetricKeys: existing, language: "en" });
    expect(problems).toContain("unjustified_new_metric_key");
    expect(problems).toContain("metric_key_continuity");
  });
  it("requires focus metrics as rating questions", () => {
    const out = assessment([
      q("rating", "How satisfied are you overall this week?", "overall_satisfaction"),
      q("multiple_choice", "How engaging was it?", "engagement", { options: ["Very", "Not really"] }),
    ]);
    expect(verifyGeneratedAssessment(out, { focusMetricKeys: ["engagement"] }))
      .toContain("missing_focus_metric");
  });
  it("rejects leading, repeated and wrong-language questions", () => {
    const out = assessment([
      q("rating", "Don't you agree the club is great?", "overall_satisfaction"),
      q("rating", "How engaging were the activities this week?", "engagement"),
    ]);
    const problems = verifyGeneratedAssessment(out, {
      language: "ar",
      previousQuestions: ["How engaging were the activities this week?"],
    });
    expect(problems).toContain("leading_question");
    expect(problems).toContain("repeated_previous_question");
    expect(problems).toContain("wrong_language");
  });
});
