export const DEFAULT_MIN_RESPONSES = 5;

/**
 * Privacy threshold from the environment. Anything that is not a whole number >= 1
 * (blank, "abc", "0", "-2", "2.5") falls back to the default, so a typo can never switch the protection off.
 */
export function parseMinResponses(raw: string | undefined, fallback = DEFAULT_MIN_RESPONSES): number {
  const text = raw?.trim();
  if (!text || !/^\d+$/.test(text)) return fallback;
  const n = Number(text);
  return n >= 1 ? n : fallback;
}

export const env = {
  llmModel: process.env.LLM_MODEL?.trim() || "claude-sonnet-5-5",
  minResponses: parseMinResponses(process.env.MIN_RESPONSES_THRESHOLD),
};

/** Server-only secrets: read lazily so missing values fail at use, not import. */
export function requireServerEnv(name: "ANTHROPIC_API_KEY" | "CRON_SECRET"): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}