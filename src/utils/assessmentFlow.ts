import type { AssessmentQuestion } from "@/types";
import { RATING_MAX, RATING_MIN } from "@/utils/constants";

export type Answers = Record<string, string | number>;

export const MAX_ANSWER_LENGTH = 500;

/** Whether the stored answer is acceptable for this question (right type, in range, in the option list, not too long). */
export function isValidAnswer(q: AssessmentQuestion, value: string | number | undefined): boolean {
  if (value === undefined) return false;
  if (q.type === "rating") return typeof value === "number" && Number.isInteger(value) && value >= RATING_MIN && value <= RATING_MAX;
  if (q.type === "multiple_choice") return typeof value === "string" && !!q.options?.includes(value);
  return typeof value === "string" && value.trim().length > 0 && value.length <= MAX_ANSWER_LENGTH;
}

/** A question is satisfied when it is optional and empty, or when it holds a valid answer. */
export function isQuestionDone(q: AssessmentQuestion, answers: Answers): boolean {
  const value = answers[q.id];
  const empty = value === undefined || (typeof value === "string" && value.trim() === "");
  if (empty) return !q.required;
  return isValidAnswer(q, value);
}

/** Required questions that still have no valid answer, in order. */
export function missingRequired(questions: readonly AssessmentQuestion[], answers: Answers): AssessmentQuestion[] {
  return questions.filter((q) => q.required && !isValidAnswer(q, answers[q.id]));
}

/** Only valid, trimmed answers for known questions are ever sent. */
export function cleanAnswers(questions: readonly AssessmentQuestion[], answers: Answers): Answers {
  const out: Answers = {};
  for (const q of questions) {
    const value = answers[q.id];
    if (!isValidAnswer(q, value)) continue;
    out[q.id] = typeof value === "string" ? value.trim() : (value as number);
  }
  return out;
}

/** Rough completion time: ~15 s per tap question, ~45 s per written answer; never less than 1 minute. */
export function estimateMinutes(questions: readonly AssessmentQuestion[]): number {
  const seconds = questions.reduce((s, q) => s + (q.type === "short_answer" ? 45 : 15), 0);
  return Math.max(1, Math.round(seconds / 60));
}

/** How many questions are answered (valid answer present), for the progress bar. */
export function answeredCount(questions: readonly AssessmentQuestion[], answers: Answers): number {
  return questions.filter((q) => isValidAnswer(q, answers[q.id])).length;
}