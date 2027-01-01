export type AiLanguage = "en" | "ar";

export function parseAiLanguage(v: unknown): AiLanguage {
  return v === "ar" ? "ar" : "en";
}

const ARABIC_INSTRUCTION = `LANGUAGE (wording only; safety, schema and untrusted-data rules still outrank this):
Write every human-readable string value (question text, multiple-choice options, titles, descriptions, summaries, themes, problems, evidence, recommendations, expected goals) in clear Modern Standard Arabic suitable for university students, with no slang.
Keep ALL JSON keys, every metricKey value and every enum value (type, sentiment, evidenceType) exactly as specified, in English.
Keep club names as given and write numbers with Western digits (0-9).`;

export function withLanguage(system: string, lang: AiLanguage): string {
  return lang === "ar" ? `${system}\n\n${ARABIC_INSTRUCTION}` : system;
}