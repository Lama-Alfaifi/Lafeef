import type { ChoiceResult, MetricValue, TrendDirection } from "@/types";
import { classifyMetric } from "@/lib/analytics";
import { HIGH_SCORE_THRESHOLD, LOW_SCORE_THRESHOLD, RATING_MAX, RATING_MIN } from "@/utils/constants";
import { normalizeArabicText } from "./sanitize";
import { stripControlPatterns } from "./promptSafety";
import type { AnalysisOutput, GeneratedAssessment } from "./schemas";
import { isDuplicateRecommendation, recommendationSimilarity } from "@/utils/recommendationDedupe";

type Trends = Record<string, { change: number; direction: TrendDirection; previousWeekId?: string; gapWeeks?: number }>;
interface Finding { metricKeys: string[]; evidenceType?: "low_score" | "declining_trend" | "repeated_feedback" }

const th = { low: LOW_SCORE_THRESHOLD, high: HIGH_SCORE_THRESHOLD };

/** A strength needs at least one cited metric that is genuinely high and not declining. */
export function isStrengthSupported(f: Finding, metrics: MetricValue[], trends: Trends): boolean {
  return f.metricKeys.some((k) => {
    const m = metrics.find((x) => x.metricKey === k);
    return !!m && classifyMetric(m, trends[k], th).strength;
  });
}

/**
 * An area for improvement must be backed by the evidence type it claims:
 * a low score, a declining trend, or a repeated complaint (>=2 mentions, enforced by schema).
 */
export function isAreaSupported(
  f: Finding,
  metrics: MetricValue[],
  trends: Trends,
  hasThemes: boolean,
): boolean {
  if (f.evidenceType === "repeated_feedback") return hasThemes;
  const evidence = f.evidenceType;
  return f.metricKeys.some((k) => {
    const m = metrics.find((x) => x.metricKey === k);
    if (!m) return false;
    const reasons = classifyMetric(m, trends[k], th).weaknessReasons;
    return evidence ? reasons.includes(evidence) : reasons.length > 0;
  });
}

/* ------------------------------------------------------------------ */
/* Deterministic verification of AI free text                          */
/*                                                                     */
/* Fail-safe policy: unsupported findings/themes/recommendations are   */
/* dropped, unsupported metric citations are pruned, and an            */
/* unsupported executive summary is replaced with a deterministic      */
/* fallback. Nothing unsupported is published silently; the report     */
/* records drop counts and reason codes (never the dropped text).      */
/* ------------------------------------------------------------------ */

export interface AnalysisVerificationContext {
  metrics: MetricValue[];
  trends: Trends;
  responseCount: number;
  responseRate: number;
  eligibleMembers?: number;
  overallSatisfaction: number | null;
  weekId?: string;
  /** Distinct respondents behind the released comments. */
  commentRespondents: number;
  /** Comments actually included in the prompt after caps. */
  commentsIncluded: number;
  /** Sanitized comments, used only to detect verbatim quotes. */
  comments?: string[];
  historyAverages?: number[];
  openRecommendations?: { recommendation: string; metricKey?: string; status?: string }[];
  /** Open + recently completed recommendations for cross-week dedupe. */
  existingRecommendations?: { recommendation: string; metricKey?: string; status?: string }[];
  /** Privacy-safe multiple-choice results the model may cite. */
  choiceResults?: ChoiceResult[];
  fallbackSummary: string;
}

export interface VerificationReport {
  droppedStrengths: number;
  droppedAreas: number;
  droppedThemes: number;
  droppedRecommendations: number;
  prunedMetricKeys: number;
  repairedSummary: boolean;
  reasons: string[];
}

const normalizeForMatch = (text: string) =>
  normalizeArabicText(text).toLowerCase().replace(/\s+/g, " ").trim();

function normalizeDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\u066B/g, ".")
    .replace(/\u066C/g, "")
    .replace(/\u066A/g, "%");
}

const CAUSAL_PATTERNS: RegExp[] = [
  /\bbecause\b/i, /\bdue to\b/i, /\bcaused by\b/i, /\bcaused\b/i, /\bthanks to\b/i,
  /\bled to\b/i, /\bresulted in\b/i, /\bas a result of\b/i, /\bdriven by\b/i,
  /\bthe (?:effect|impact) of\b[^.]{0,60}\bon\b/i,
  /بسبب/, /بفضل/, /نتيجة\s*ل/, /أدى\s+إلى/, /ادى\s+الى/, /تسبب\s+في/, /يعود\s+إلى/, /من\s+جراء/, /كان\s+سبب/,
];

/** Pattern-based causal-claim detection (English + Arabic). */
export function containsCausalClaim(text: string): boolean {
  const normalized = normalizeArabicText(text);
  return CAUSAL_PATTERNS.some((pattern) => pattern.test(normalized));
}

interface ExtractedNumber {
  value: number;
  decimals: number;
  isPercent: boolean;
  index: number;
  raw: string;
}

export function extractNumbers(text: string): ExtractedNumber[] {
  const normalized = normalizeDigits(text);
  const out: ExtractedNumber[] = [];
  const re = /-?\d+(?:\.\d+)?(\s*(?:%|percent|بالمئة|في المئة))?/gi;
  for (const match of normalized.matchAll(re)) {
    const raw = match[0];
    const numeric = raw.replace(/\s*(?:%|percent|بالمئة|في المئة)$/i, "");
    out.push({
      value: Number(numeric),
      decimals: numeric.includes(".") ? numeric.split(".")[1]!.length : 0,
      isPercent: Boolean(match[1]),
      index: match.index,
      raw,
    });
  }
  return out;
}

const matchesAllowed = (value: number, decimals: number, allowed: readonly number[]) =>
  allowed.some((candidate) => Math.abs(candidate - value) <= 0.5 * 10 ** -decimals + 1e-9);

const COUNT_NOUN = /(?:students?|members?|respondents?|responses?|comments?|mentions?|people|participants?|طالب(?:ا|ة)?|طلاب|عضو(?:ا)?|أعضاء|ردود|رد|تعليقات|تعليق|مشارك(?:ين|ون)?)/i;
const METRIC_NOUN = /(?:average|score|rating|satisfaction|mean|متوسط|درجة|تقييم|رضا)/i;
const STRUCTURAL_NOUN = /(?:areas?|strengths?|themes?|recommendations?|questions?|metrics?|مجالات|نقاط|موضوعات|توصيات|أسئلة|مقاييس)/i;

const SPELLED_COUNTS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  واحد: 1, واحدة: 1, اثنان: 2, اثنين: 2, ثلاثة: 3, ثلاث: 3, أربعة: 4, أربع: 4, خمسة: 5, خمس: 5,
  ستة: 6, ست: 6, سبعة: 7, سبع: 7, ثمانية: 8, ثماني: 8, تسعة: 9, تسع: 9, عشرة: 10, عشر: 10,
};

interface AllowedNumbers {
  values: number[];
  percents: number[];
  counts: number[];
  metricValues: number[];
}

function allowedNumbers(ctx: AnalysisVerificationContext, themeMentions: number[] = []): AllowedNumbers {
  const averages = ctx.metrics.map((m) => m.average);
  const changes = Object.values(ctx.trends).flatMap((t) => [t.change, Math.abs(t.change)]);
  const history = ctx.historyAverages ?? [];
  const choiceCounts = (ctx.choiceResults ?? []).flatMap((c) => [
    c.responseCount, ...c.options.map((o) => o.count),
  ]);
  const counts = [
    ctx.responseCount, ctx.commentRespondents, ctx.commentsIncluded, ...choiceCounts,
    ...(ctx.eligibleMembers !== undefined ? [ctx.eligibleMembers] : []),
    ...ctx.metrics.map((m) => m.responseCount),
    ...themeMentions,
  ];
  const weekParts = [
    ...(ctx.weekId ? ctx.weekId.split("-W").map(Number).filter(Number.isFinite) : []),
    ...Object.values(ctx.trends).flatMap((t) => [
      ...(t.gapWeeks !== undefined ? [t.gapWeeks] : []),
      ...(t.previousWeekId ? t.previousWeekId.split("-W").map(Number).filter(Number.isFinite) : []),
    ]),
  ];
  const metricValues = [
    ...averages, ...history, ...changes,
    ...(ctx.overallSatisfaction !== null ? [ctx.overallSatisfaction] : []),
  ];
  const values = [
    ...metricValues, ...counts, ...weekParts,
    ctx.responseRate, RATING_MIN, RATING_MAX, LOW_SCORE_THRESHOLD, HIGH_SCORE_THRESHOLD,
    0, 1, 2, 3, 4, 5, // rating scale and small structural counts
  ];
  const percents = [
    ctx.responseRate * 100, (1 - ctx.responseRate) * 100,
    ...(ctx.choiceResults ?? []).flatMap((c) => c.options.map((o) => o.percent)),
    ...averages.map((a) => (a / RATING_MAX) * 100),
    ...(ctx.overallSatisfaction !== null ? [(ctx.overallSatisfaction / RATING_MAX) * 100] : []),
  ];
  return { values, percents, counts, metricValues };
}

/** Reason codes for unsupported numbers/claims in one factual field. */
function checkFactualText(text: string, allowed: AllowedNumbers, knownKeys: Set<string>): string[] {
  const reasons = new Set<string>();
  if (containsCausalClaim(text)) reasons.add("causal_claim");
  const normalized = normalizeDigits(text);

  for (const token of normalized.matchAll(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g)) {
    if (!knownKeys.has(token[0]) && !["low_score", "declining_trend", "repeated_feedback"].includes(token[0])) {
      reasons.add("unknown_metric");
    }
  }

  for (const num of extractNumbers(text)) {
    // "4.2 out of 5" / "٤٫٢ من ٥": the scale denominator is not a count claim.
    const before = normalized.slice(Math.max(0, num.index - 12), num.index);
    if (num.value === RATING_MAX && /(?:out of|\/|من)\s*$/i.test(before)) continue;
    const window = normalized.slice(Math.max(0, num.index - 32), num.index + num.raw.length + 32);
    if (num.isPercent) {
      if (!matchesAllowed(num.value, num.decimals, allowed.percents)) reasons.add("unsupported_percent");
    } else if (COUNT_NOUN.test(window) && num.decimals === 0 && num.value > RATING_MAX) {
      if (!allowed.counts.includes(num.value)) reasons.add("unsupported_count");
    } else if (COUNT_NOUN.test(window) && num.decimals === 0 && !allowed.counts.includes(num.value)
      && !STRUCTURAL_NOUN.test(window)) {
      // A small count of people/comments must still be a real count.
      reasons.add("unsupported_count");
    } else if (METRIC_NOUN.test(window) && !matchesAllowed(num.value, num.decimals, [...allowed.metricValues, RATING_MIN, RATING_MAX])) {
      reasons.add("unsupported_number");
    } else if (!matchesAllowed(num.value, num.decimals, allowed.values)) {
      reasons.add("unsupported_number");
    }
  }

  const lowered = normalizeForMatch(text);
  for (const [word, value] of Object.entries(SPELLED_COUNTS)) {
    const pattern = new RegExp(`(?:^|\\s)${word}\\s+\\S{0,12}?${COUNT_NOUN.source}`, "i");
    if (pattern.test(lowered) && !allowed.counts.includes(value)) reasons.add("unsupported_count");
  }
  if (/\b(?:half|quarter)\b[^.]{0,24}(?:members|students|respondents|responses|comments)/i.test(lowered)
    || /(?:نصف|ربع)\s+(?:الأعضاء|الطلاب|الردود|التعليقات)/.test(lowered)) {
    const claimed = /half|نصف/.test(lowered) ? 50 : 25;
    if (!matchesAllowed(claimed, 0, allowed.percents)) reasons.add("unsupported_percent");
  }
  if (/\b(?:most|majority of)\s+(?:members|students|respondents|responses|comments)\b/i.test(lowered)
    || /(?:معظم|أغلبية)\s+(?:الأعضاء|الطلاب|الردود|التعليقات)/.test(lowered)) {
    reasons.add("unsupported_quantifier");
  }
  return [...reasons];
}

/** Prescriptive text (recommendation/goal): targets allowed, factual claims are not. */
function checkPrescriptiveText(
  text: string,
  allowed: AllowedNumbers,
  options: { baseline?: number; isGoal: boolean; responseRate: number },
): string[] {
  const reasons = new Set<string>();
  if (containsCausalClaim(text)) reasons.add("causal_claim");
  for (const num of extractNumbers(text)) {
    if (num.isPercent) {
      if (num.value < 0 || num.value > 100) reasons.add("unsupported_percent");
      else if (options.isGoal && /(?:response|participation|مشاركة|استجابة)/i.test(text)
        && !matchesAllowed(num.value, num.decimals, allowed.percents)
        && num.value <= options.responseRate * 100) reasons.add("goal_not_above_baseline");
      continue;
    }
    if (options.isGoal && num.value >= RATING_MIN && num.value <= RATING_MAX) {
      // A rating-range number after "to/above/reach" (or with decimals) is a
      // target, even when it coincides with the scale or another metric.
      const before = normalizeDigits(text).slice(Math.max(0, num.index - 24), num.index);
      const isTarget = /(?:\bto|\babove|\bover|\breach|at least|إلى|فوق)\s*$/i.test(before)
        || (num.decimals > 0 && !matchesAllowed(num.value, num.decimals, allowed.metricValues));
      if (isTarget) {
        const maintain = /(?:maintain|keep|الحفاظ)/i.test(text);
        if (options.baseline !== undefined
          && (maintain ? num.value < options.baseline - 0.3 : num.value <= options.baseline)) {
          reasons.add("goal_not_above_baseline");
        }
        continue;
      }
    }
    if (matchesAllowed(num.value, num.decimals, allowed.values)) continue;
    // Frequencies/durations in an action plan are prescriptions, not claims.
    if (!options.isGoal && num.value >= 0 && num.value <= 366 && num.decimals === 0) continue;
    if (!options.isGoal && num.value > 0 && num.value <= RATING_MAX - RATING_MIN) continue; // "increase by 0.5"
    if (options.isGoal && num.value > RATING_MAX && allowed.counts.some((c) => num.value <= c)) continue;
    reasons.add("unsupported_number");
  }
  return [...reasons];
}

const wordSet = (text: string) =>
  new Set(normalizeForMatch(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));

export function verifyAnalysisOutput(
  out: AnalysisOutput,
  ctx: AnalysisVerificationContext,
): { output: AnalysisOutput; report: VerificationReport } {
  const maxMentionsForCounts = Math.min(ctx.commentRespondents, ctx.commentsIncluded);
  const allowed = allowedNumbers(ctx, out.feedback_themes
    .map((t) => t.mentions)
    .filter((m) => m >= 2 && m <= maxMentionsForCounts));
  const knownKeys = new Set([
    ...ctx.metrics.map((m) => m.metricKey),
    ...(ctx.choiceResults ?? []).flatMap((c) => (c.metricKey ? [c.metricKey] : [])),
  ]);
  const reasons = new Set<string>();
  let prunedMetricKeys = 0;

  const pruneKeys = (keys: string[], keep: (key: string) => boolean) => {
    const kept = [...new Set(keys)].filter((key) => knownKeys.has(key) && keep(key));
    prunedMetricKeys += keys.length - kept.length;
    if (keys.some((key) => !knownKeys.has(key))) reasons.add("unknown_metric");
    return kept;
  };
  const mentionsForeignMetric = (text: string, ownKeys: string[]) =>
    [...knownKeys].some((key) => text.includes(key) && !ownKeys.includes(key));

  // Themes first: repeated-feedback areas depend on verified themes.
  const maxMentions = Math.min(ctx.commentRespondents, ctx.commentsIncluded);
  const seenThemes = new Set<string>();
  const themes = out.feedback_themes.filter((theme) => {
    const themeReasons = checkFactualText(theme.theme, allowed, knownKeys);
    if (ctx.commentsIncluded === 0 || theme.mentions < 2 || theme.mentions > maxMentions) {
      themeReasons.push("mentions_out_of_range");
    }
    const normalizedTheme = normalizeForMatch(theme.theme);
    if (seenThemes.has(normalizedTheme)) themeReasons.push("duplicate_theme");
    if (normalizedTheme.length >= 30 && (ctx.comments ?? []).some((comment) => {
      const normalizedComment = normalizeForMatch(comment);
      return normalizedComment.includes(normalizedTheme) || normalizedTheme.includes(normalizedComment);
    })) themeReasons.push("verbatim_quote");
    themeReasons.forEach((r) => reasons.add(r));
    if (themeReasons.length) return false;
    seenThemes.add(normalizedTheme);
    return true;
  });

  const seenTitles = new Set<string>();
  const verifyFinding = <T extends AnalysisOutput["strengths"][number]>(
    finding: T,
    supportedKeys: string[],
  ): T | null => {
    const text = `${finding.title} ${finding.description}`;
    const findingReasons = checkFactualText(text, allowed, knownKeys);
    if (!supportedKeys.length) findingReasons.push("unsupported_evidence");
    if (mentionsForeignMetric(text, supportedKeys)) findingReasons.push("metric_mismatch");
    const normalizedTitle = normalizeForMatch(finding.title);
    if (seenTitles.has(normalizedTitle)) findingReasons.push("duplicate_finding");
    findingReasons.forEach((r) => reasons.add(r));
    if (findingReasons.length) return null;
    seenTitles.add(normalizedTitle);
    return { ...finding, metricKeys: supportedKeys };
  };

  const strengths = out.strengths.flatMap((finding) => {
    const keys = pruneKeys(finding.metricKeys, (key) => isStrengthSupported({ metricKeys: [key] }, ctx.metrics, ctx.trends));
    const verified = verifyFinding(finding, keys);
    return verified ? [{ ...verified, evidenceType: undefined }] : [];
  });

  const areaIndexMap = new Map<number, number>();
  const areas: AnalysisOutput["areas_for_improvement"] = [];
  out.areas_for_improvement.forEach((finding, index) => {
    const keys = finding.evidenceType === "repeated_feedback"
      ? pruneKeys(finding.metricKeys, () => true)
      : pruneKeys(finding.metricKeys, (key) =>
          isAreaSupported({ metricKeys: [key], evidenceType: finding.evidenceType }, ctx.metrics, ctx.trends, themes.length > 0));
    const supported = finding.evidenceType === "repeated_feedback"
      ? (themes.length > 0 ? keys : [])
      : keys;
    // A repeated-feedback area may cite no metric; evidence comes from themes.
    const verified = finding.evidenceType === "repeated_feedback" && themes.length > 0
      ? verifyFinding(finding, keys.length ? keys : ["__themes__"])
      : verifyFinding(finding, supported);
    if (!verified) return;
    areaIndexMap.set(index, areas.length);
    areas.push({ ...verified, metricKeys: keys });
  });

  const recommendations: AnalysisOutput["recommendations"] = [];
  for (const rec of out.recommendations) {
    const newIndex = areaIndexMap.get(rec.improvementIndex);
    if (newIndex === undefined) {
      reasons.add("recommendation_without_area");
      continue;
    }
    const area = areas[newIndex]!;
    const targetKey = area.metricKeys[0];
    const targetMetric = ctx.metrics.find((m) => m.metricKey === targetKey);
    const recReasons = [
      ...checkFactualText(`${rec.problem} ${rec.evidence}`, allowed, knownKeys),
      ...checkPrescriptiveText(rec.recommendation, allowed, { baseline: targetMetric?.average, isGoal: false, responseRate: ctx.responseRate }),
      ...checkPrescriptiveText(rec.expectedGoal, allowed, { baseline: targetMetric?.average, isGoal: true, responseRate: ctx.responseRate }),
    ];
    if (mentionsForeignMetric(`${rec.problem} ${rec.evidence}`, area.metricKeys)) recReasons.push("metric_mismatch");

    // Evidence must actually tie back to the area it answers.
    const evidenceText = normalizeForMatch(`${rec.problem} ${rec.evidence}`);
    const tiedToMetric = Boolean(targetMetric) && (
      evidenceText.includes(targetMetric!.metricKey)
      || (targetMetric!.label.length >= 4 && evidenceText.includes(normalizeForMatch(targetMetric!.label)))
      || extractNumbers(`${rec.problem} ${rec.evidence}`).some((n) =>
        !n.isPercent && matchesAllowed(n.value, n.decimals, [targetMetric!.average]))
    );
    const tiedToTheme = themes.some((theme) => {
      const themeWords = wordSet(theme.theme);
      const shared = [...themeWords].filter((w) => wordSet(evidenceText).has(w)).length;
      return shared >= Math.min(2, themeWords.size) && themeWords.size > 0;
    });
    if (!tiedToMetric && !tiedToTheme) recReasons.push("evidence_mismatch");

    const duplicate = isDuplicateRecommendation(
      { recommendation: rec.recommendation, metricKey: targetKey },
      [
        ...recommendations.map((r) => ({
          recommendation: r.recommendation,
          metricKey: areas[r.improvementIndex]?.metricKeys[0],
        })),
        ...(ctx.existingRecommendations ?? ctx.openRecommendations ?? []),
      ],
    );
    if (duplicate) recReasons.push("duplicate_recommendation");

    recReasons.forEach((r) => reasons.add(r));
    if (recReasons.length) continue;
    recommendations.push({ ...rec, improvementIndex: newIndex });
  }

  const summaryReasons = checkFactualText(out.executive_summary, allowed, knownKeys);
  summaryReasons.forEach((r) => reasons.add(r));
  const repairedSummary = summaryReasons.length > 0;

  return {
    output: {
      executive_summary: repairedSummary ? ctx.fallbackSummary : out.executive_summary,
      strengths,
      areas_for_improvement: areas,
      feedback_themes: themes,
      recommendations,
    },
    report: {
      droppedStrengths: out.strengths.length - strengths.length,
      droppedAreas: out.areas_for_improvement.length - areas.length,
      droppedThemes: out.feedback_themes.length - themes.length,
      droppedRecommendations: out.recommendations.length - recommendations.length,
      prunedMetricKeys,
      repairedSummary,
      reasons: [...reasons].sort(),
    },
  };
}

export interface GeneratedAssessmentContext {
  focusMetricKeys?: string[];
  /** Metric keys used in earlier weeks; new keys need justification. */
  existingMetricKeys?: string[];
  previousQuestions?: string[];
  language?: "en" | "ar";
}

/** Deterministic checks for generated assessments. Returns problem codes. */
export function verifyGeneratedAssessment(
  out: GeneratedAssessment,
  options: GeneratedAssessmentContext = {},
): string[] {
  const problems = new Set<string>();
  const personal = /(?:\bname\b|\bemail\b|\bphone\b|\baddress\b|اسمك|بريدك|هاتفك|رقم جوالك|عنوانك)/i;
  const leading = /(?:don'?t you agree|wouldn'?t you|how (?:great|amazing|wonderful)|ألا توافق|ما مدى روعة)/i;
  const arabic = /[\u0600-\u06FF]/;
  const seen: string[] = [];
  for (const question of out.questions) {
    const text = [question.text, ...(question.options ?? [])].join(" ");
    if (seen.some((prev) => recommendationSimilarity(prev, question.text) >= 0.85)) {
      problems.add("duplicate_question");
    }
    seen.push(question.text);
    if ((options.previousQuestions ?? []).some(
      (prev) => recommendationSimilarity(prev, question.text) >= 0.9,
    )) problems.add("repeated_previous_question");
    if (personal.test(text)) problems.add("personal_data_question");
    if (leading.test(text)) problems.add("leading_question");
    if (/https?:\/\/|[\w.+-]+@[\w-]+\.[\w.-]+|(?:\+?\d[\s-]?){8,15}/.test(text)) problems.add("link_or_contact");
    if (stripControlPatterns(text) !== text || containsCausalClaim(text)) problems.add("control_pattern");
    const optionKeys = (question.options ?? []).map((o) => normalizeForMatch(o));
    if (new Set(optionKeys).size !== optionKeys.length) problems.add("duplicate_option");
    if (options.language === "ar" && !arabic.test(question.text)) problems.add("wrong_language");
    if (options.language === "en" && arabic.test(text)) problems.add("wrong_language");
    if (question.newMetricReason
      && (personal.test(question.newMetricReason)
        || stripControlPatterns(question.newMetricReason) !== question.newMetricReason)) {
      problems.add("invalid_new_metric_reason");
    }
  }
  for (const key of options.focusMetricKeys ?? []) {
    if (!out.questions.some((q) => q.type === "rating" && q.metricKey === key)) {
      problems.add("missing_focus_metric");
    }
  }
  if (options.existingMetricKeys) {
    const existing = new Set(options.existingMetricKeys);
    const keyed = out.questions.filter((q) => q.metricKey);
    const fresh = keyed.filter((q) => !existing.has(q.metricKey!));
    if (fresh.some((q) => !q.newMetricReason || q.newMetricReason.trim().length < 10)) {
      problems.add("unjustified_new_metric_key");
    }
    // Continuity: once enough keys exist, most questions must reuse them.
    if (existing.size >= 4) {
      const reused = keyed.length - fresh.length;
      if (fresh.length > 2 || reused < Math.ceil(keyed.length / 2)) {
        problems.add("metric_key_continuity");
      }
    }
  }
  return [...problems];
}
