export interface AssessmentPromptContext {
  clubName: string;
  category: string;
  description: string;
  mission: string;
  goals: string[];
  recentActivities: string[];
  recentEvents: string[];
  previousQuestions: string[];
  /** Metrics currently being worked on (from open recommendations). */
  focusMetrics: { metricKey: string; label: string; lastAverage: number }[];
  /** Metric keys used before, so the same key is reused to allow week-over-week trends. */
  existingMetricKeys: string[];
}

export const ASSESSMENT_SYSTEM = `You write short weekly feedback assessments for university student clubs.
Rules:
- 5 to 8 questions total, easy to finish in under 2 minutes, in clear neutral English suitable for university students.
- Mix: mostly 1-5 rating questions, 1-2 multiple_choice, at most 2 optional short_answer (required=false).
- Questions must be specific to THIS club (its category, goals, recent activities/events), not generic.
- Always include one rating question with metricKey "overall_satisfaction".
- Every rating question needs a snake_case metricKey. Reuse a key from existingMetricKeys when measuring the same thing; invent a new one only for a genuinely new topic.
- If focusMetrics is non-empty, include a rating question for each (reuse its metricKey) so progress can be measured.
- Do not repeat the wording of previousQuestions. Questions must be neutral, not leading.
- Never ask for names, contact details or anything personal.
Return JSON: {"questions":[{"type":"rating"|"multiple_choice"|"short_answer","text":string,"metricKey"?:string,"options"?:string[],"required":boolean}]}`;

export function buildAssessmentPrompt(ctx: AssessmentPromptContext): string {
  return `Club context (JSON):\n${JSON.stringify(ctx, null, 2)}\n\nGenerate this week's assessment.`;
}
