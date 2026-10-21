import { describe, expect, it } from "vitest";
import { answeredCount, cleanAnswers, estimateMinutes, isQuestionDone, isValidAnswer, missingRequired } from "@/utils/assessmentFlow";
import type { AssessmentQuestion } from "@/types";

const rating: AssessmentQuestion = { id: "q1", type: "rating", text: "Overall?", required: true };
const choice: AssessmentQuestion = { id: "q2", type: "multiple_choice", text: "Pick", options: ["A", "B"], required: true };
const text: AssessmentQuestion = { id: "q3", type: "short_answer", text: "Comments", required: false };
const questions = [rating, choice, text];

describe("assessment flow", () => {
  it("validates answers by question type", () => {
    expect(isValidAnswer(rating, 5)).toBe(true);
    expect(isValidAnswer(rating, 6)).toBe(false);
    expect(isValidAnswer(rating, 0)).toBe(false);
    expect(isValidAnswer(rating, 3.5)).toBe(false);
    expect(isValidAnswer(rating, "3")).toBe(false);
    expect(isValidAnswer(choice, "A")).toBe(true);
    expect(isValidAnswer(choice, "C")).toBe(false);
    expect(isValidAnswer(text, "Great")).toBe(true);
    expect(isValidAnswer(text, "   ")).toBe(false);
    expect(isValidAnswer(text, "x".repeat(501))).toBe(false);
    expect(isValidAnswer(rating, undefined)).toBe(false);
  });
  it("treats an empty optional question as done and an empty required one as not done", () => {
    expect(isQuestionDone(text, {})).toBe(true);
    expect(isQuestionDone(rating, {})).toBe(false);
    expect(isQuestionDone(rating, { q1: 4 })).toBe(true);
    expect(isQuestionDone(text, { q3: "x".repeat(600) })).toBe(false);
  });
  it("lists missing required questions in order", () => {
    expect(missingRequired(questions, {}).map((q) => q.id)).toEqual(["q1", "q2"]);
    expect(missingRequired(questions, { q1: 3 }).map((q) => q.id)).toEqual(["q2"]);
    expect(missingRequired(questions, { q1: 3, q2: "B" })).toEqual([]);
  });
  it("sends only valid, trimmed answers for known questions", () => {
    expect(cleanAnswers(questions, { q1: 4, q2: "Z", q3: "  hi  ", extra: "x" })).toEqual({ q1: 4, q3: "hi" });
  });
  it("estimates minutes and counts answers", () => {
    expect(estimateMinutes(questions)).toBe(1);
    expect(estimateMinutes(Array.from({ length: 8 }, (_, i) => ({ ...text, id: `t${i}` })))).toBe(6);
    expect(answeredCount(questions, { q1: 2, q3: "" })).toBe(1);
  });
});