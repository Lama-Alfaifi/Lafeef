import { normalizeArabicText } from "@/lib/ai/sanitize";

/**
 * Deterministic near-duplicate detection for recommendations.
 * Token containment after stopword removal, light stemming and a small
 * synonym map; no embeddings, so results are reproducible and testable.
 */

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "to", "of", "in", "on", "for", "with", "at", "by",
  "each", "every", "all", "more", "should", "will", "this", "that", "their", "them",
  "في", "من", "إلى", "على", "أن", "ما", "لا", "هو", "هي", "كل", "بعد", "قبل", "عند",
]);

const SYNONYMS: Record<string, string> = {
  reminder: "remind", reminders: "remind", reminding: "remind", notify: "remind",
  notification: "remind", notifications: "remind", message: "remind", messages: "remind",
  meeting: "session", meetings: "session", sessions: "session",
  activity: "event", activities: "event", events: "event", workshop: "event", workshops: "event",
  member: "student", members: "student", students: "student",
  weekly: "week", regularly: "regular", schedule: "plan", scheduled: "plan", scheduling: "plan",
  تذكير: "تنبيه", رسالة: "تنبيه", رسائل: "تنبيه", إشعار: "تنبيه",
  اجتماع: "جلسة", لقاء: "جلسة", فعالية: "نشاط", فعاليات: "نشاط", أنشطة: "نشاط",
  أعضاء: "طالب", طلاب: "طالب", عضو: "طالب",
};

function stem(word: string): string {
  let w = SYNONYMS[word] ?? word;
  if (/^[a-z]+$/.test(w)) {
    w = w.replace(/(ing|edly|edly|ed|es|s)$/, (suffix) =>
      w.length - suffix.length >= 3 ? "" : suffix);
    w = SYNONYMS[w] ?? w;
  }
  return w;
}

export function recommendationTokens(text: string): Set<string> {
  return new Set(
    normalizeArabicText(text)
      .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 2 && !STOPWORDS.has(w))
      .map(stem)
      .filter((w) => w.length > 2),
  );
}

/** 0..1 containment similarity: shared tokens over the smaller token set. */
export function recommendationSimilarity(a: string, b: string): number {
  const left = recommendationTokens(a);
  const right = recommendationTokens(b);
  if (!left.size || !right.size) return 0;
  const shared = [...left].filter((w) => right.has(w)).length;
  return shared / Math.min(left.size, right.size);
}

export const DUPLICATE_SIMILARITY_THRESHOLD = 0.6;

export interface RecommendationLike {
  recommendation: string;
  metricKey?: string | null;
  status?: string;
}

/**
 * A candidate duplicates an existing recommendation when the action text is
 * near-identical, or when it targets the same metric with substantially
 * overlapping wording. Dismissed recommendations do not block re-proposal.
 */
export function isDuplicateRecommendation(
  candidate: RecommendationLike,
  existing: readonly RecommendationLike[],
): boolean {
  return existing
    .filter((e) => e.status !== "dismissed")
    .some((e) => {
      const similarity = recommendationSimilarity(candidate.recommendation, e.recommendation);
      if (similarity >= DUPLICATE_SIMILARITY_THRESHOLD) return true;
      return Boolean(
        candidate.metricKey && e.metricKey && candidate.metricKey === e.metricKey
        && similarity >= 0.45,
      );
    });
}
