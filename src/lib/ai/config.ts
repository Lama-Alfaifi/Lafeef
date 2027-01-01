/** LLM configuration from the environment, clamped to safe ranges. */

export interface LlmConfig {
  model: string;
  timeoutMs: number;
  maxRetries: number;
  retryBaseMs: number;
  retryMaxMs: number;
  maxPromptChars: number;
  maxComments: number;
  maxCommentChars: number;
  inputCostPerMTokUsd: number | null;
  outputCostPerMTokUsd: number | null;
}

export const DEFAULT_LLM_MODEL = "claude-sonnet-5-5";

/** Whole number from env, defaulted when invalid and clamped to [min, max]. */
export function parseClampedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const text = raw?.trim();
  const parsed = text && /^-?\d+$/.test(text) ? Number(text) : fallback;
  return Math.min(max, Math.max(min, Number.isInteger(parsed) ? parsed : fallback));
}

/** Non-negative price from env; null when unset or invalid. */
export function parseOptionalPrice(raw: string | undefined): number | null {
  const text = raw?.trim();
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function resolveLlmConfig(source: Record<string, string | undefined> = process.env): LlmConfig {
  return {
    model: source.LLM_MODEL?.trim() || DEFAULT_LLM_MODEL,
    timeoutMs: parseClampedInt(source.LLM_TIMEOUT_MS, 60_000, 1_000, 240_000),
    maxRetries: parseClampedInt(source.LLM_MAX_RETRIES, 2, 0, 5),
    retryBaseMs: parseClampedInt(source.LLM_RETRY_BASE_MS, 500, 50, 10_000),
    retryMaxMs: parseClampedInt(source.LLM_RETRY_MAX_MS, 8_000, 100, 60_000),
    maxPromptChars: parseClampedInt(source.LLM_MAX_PROMPT_CHARS, 30_000, 10_000, 120_000),
    maxComments: parseClampedInt(source.LLM_MAX_COMMENTS, 60, 5, 200),
    maxCommentChars: parseClampedInt(source.LLM_MAX_COMMENT_CHARS, 500, 100, 2_000),
    inputCostPerMTokUsd: parseOptionalPrice(source.LLM_INPUT_COST_PER_MTOK_USD),
    outputCostPerMTokUsd: parseOptionalPrice(source.LLM_OUTPUT_COST_PER_MTOK_USD),
  };
}
