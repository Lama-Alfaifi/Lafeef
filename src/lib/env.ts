import { DEFAULT_LLM_MODEL } from "@/lib/ai/config";
import { DEFAULT_PRIVACY_THRESHOLD, resolvePrivacyThreshold } from "@/lib/privacy/policy";

export const DEFAULT_MIN_RESPONSES = DEFAULT_PRIVACY_THRESHOLD;

/** Privacy threshold; production values are clamped to the safe floor. */
export function parseMinResponses(
  raw: string | undefined,
  fallback = DEFAULT_MIN_RESPONSES,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): number {
  return resolvePrivacyThreshold(raw, nodeEnv, fallback);
}

export const env = {
  llmModel: process.env.LLM_MODEL?.trim() || DEFAULT_LLM_MODEL,
  minResponses: parseMinResponses(process.env.MIN_RESPONSES_THRESHOLD),
};

/** Server-only secrets: read lazily so missing values fail at use, not import. */
export function requireServerEnv(name: "ANTHROPIC_API_KEY" | "CRON_SECRET"): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}
