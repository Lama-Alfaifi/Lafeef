import "server-only";
import { z } from "zod";
import { resolveLlmConfig, type LlmConfig } from "./config";

export type AiErrorKind =
  | "config" | "input_too_large" | "auth" | "rate_limited" | "timeout"
  | "network" | "provider" | "invalid_output" | "truncated" | "refusal";

export class AiError extends Error {
  constructor(
    message: string,
    public readonly kind: AiErrorKind,
    public readonly options: { retryable?: boolean; status?: number; attempts?: number; stopReason?: string | null } = {},
  ) {
    super(message);
    this.name = "AiError";
  }
  get retryable(): boolean { return this.options.retryable ?? false; }
  get status(): number | undefined { return this.options.status; }
  get attempts(): number { return this.options.attempts ?? 0; }
}

/** Usage/latency facts about one logical call. Never contains prompt or output text. */
export interface LlmCallMeta {
  model: string;
  outcome: "success" | "error";
  attempts: number;
  latencyMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  cacheCreationInputTokens: number | null;
  cacheReadInputTokens: number | null;
  estimatedCostUsd: number | null;
  stopReason: string | null;
  status: number | null;
  errorKind: AiErrorKind | null;
}

export interface LlmTransportRequest {
  url: string;
  method: "POST";
  headers: Record<string, string>;
  body: string;
  signal: AbortSignal;
}

export interface LlmTransportResponse {
  status: number;
  headers?: { get(name: string): string | null };
  json(): Promise<unknown>;
}

export type LlmTransport = (req: LlmTransportRequest) => Promise<LlmTransportResponse>;
export type LlmLogger = (entry: Record<string, unknown>) => void;

export interface GenerateStructuredOptions<T> {
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  maxTokens?: number;
  /** Test/ops seams. Production callers omit these. */
  config?: Partial<LlmConfig>;
  apiKey?: string;
  transport?: LlmTransport;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  logger?: LlmLogger;
  onMeta?: (meta: LlmCallMeta) => void;
}

const API_URL = "https://api.anthropic.com/v1/messages";
const RETRYABLE_STATUSES = new Set([408, 409, 429, 500, 502, 503, 504, 529]);

export function classifyHttpStatus(status: number): { kind: AiErrorKind; retryable: boolean } {
  if (status === 401 || status === 403) return { kind: "auth", retryable: false };
  if (status === 429) return { kind: "rate_limited", retryable: true };
  if (status === 408) return { kind: "timeout", retryable: true };
  return { kind: "provider", retryable: RETRYABLE_STATUSES.has(status) };
}

/** Exponential backoff with full jitter; Retry-After is honoured up to the cap. */
export function computeRetryDelay(
  attempt: number,
  config: Pick<LlmConfig, "retryBaseMs" | "retryMaxMs">,
  random: () => number = Math.random,
  retryAfterMs?: number | null,
): number {
  if (retryAfterMs !== undefined && retryAfterMs !== null && retryAfterMs >= 0) {
    return Math.min(retryAfterMs, config.retryMaxMs);
  }
  const cap = Math.min(config.retryMaxMs, config.retryBaseMs * 2 ** Math.max(0, attempt - 1));
  return Math.floor(Math.min(1, Math.max(0, random())) * cap);
}

function parseRetryAfter(value: string | null | undefined, now: number): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

const tokenCount = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : null;

function estimateCost(config: LlmConfig, usage: Record<string, unknown> | undefined): number | null {
  const input = tokenCount(usage?.input_tokens);
  const output = tokenCount(usage?.output_tokens);
  if (input === null || output === null) return null;
  if (config.inputCostPerMTokUsd === null || config.outputCostPerMTokUsd === null) return null;
  // Cache tokens are priced at the input rate: a documented approximation.
  const billableInput = input + (tokenCount(usage?.cache_creation_input_tokens) ?? 0) + (tokenCount(usage?.cache_read_input_tokens) ?? 0);
  const cost = (billableInput * config.inputCostPerMTokUsd + output * config.outputCostPerMTokUsd) / 1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}

const defaultTransport: LlmTransport = async (req) => {
  const res = await fetch(req.url, { method: req.method, headers: req.headers, body: req.body, signal: req.signal });
  return { status: res.status, headers: res.headers, json: () => res.json() };
};

const defaultLogger: LlmLogger = (entry) => console.info(JSON.stringify(entry));

/**
 * Calls the LLM and returns output validated against a zod schema.
 * Only transient failures (timeout, network, 408/409/429/5xx) are retried,
 * with bounded exponential backoff and jitter. Invalid/truncated output and
 * auth/config errors fail immediately so cost stays bounded.
 */
export async function generateStructured<T>(opts: GenerateStructuredOptions<T>): Promise<T> {
  const config: LlmConfig = { ...resolveLlmConfig(), ...opts.config };
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const random = opts.random ?? Math.random;
  const rawLogger = opts.logger ?? defaultLogger;
  const logger: LlmLogger = (entry) => { try { rawLogger(entry); } catch { /* logging must not break the call */ } };
  const transport = opts.transport ?? defaultTransport;
  const startedAt = now();
  const meta: LlmCallMeta = {
    model: config.model, outcome: "error", attempts: 0, latencyMs: 0,
    inputTokens: null, outputTokens: null, cacheCreationInputTokens: null,
    cacheReadInputTokens: null, estimatedCostUsd: null, stopReason: null,
    status: null, errorKind: null,
  };
  const finish = () => {
    meta.latencyMs = Math.max(0, now() - startedAt);
    try { opts.onMeta?.({ ...meta }); } catch { /* observability must not break the call */ }
  };
  const fail = (error: AiError): never => {
    meta.errorKind = error.kind;
    finish();
    throw error;
  };

  const apiKey = opts.apiKey ?? process.env.ANTHROPIC_API_KEY;
  if (!apiKey) fail(new AiError("LLM is not configured (missing API key)", "config"));
  if (!config.model) fail(new AiError("LLM is not configured (missing model)", "config"));
  const system = `${opts.system}\n\nRespond with a single valid JSON object only. No prose, no markdown fences.`;
  if (system.length + opts.prompt.length > config.maxPromptChars) {
    fail(new AiError("LLM input exceeds the configured prompt size cap", "input_too_large"));
  }
  const maxTokens = Math.min(8000, Math.max(256, Math.round(opts.maxTokens ?? 2000)));
  const body = JSON.stringify({
    model: config.model, max_tokens: maxTokens, system,
    messages: [{ role: "user", content: opts.prompt }],
  });

  let lastError: AiError | null = null;
  for (let attempt = 1; attempt <= config.maxRetries + 1; attempt++) {
    meta.attempts = attempt;
    const attemptStartedAt = now();
    let retryAfterMs: number | null = null;
    try {
      const controller = new AbortController();
      let timedOut = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          controller.abort();
          reject(new AiError("LLM request timed out", "timeout", { retryable: true, attempts: attempt }));
        }, config.timeoutMs);
      });
      let res: LlmTransportResponse;
      try {
        const pending = transport({
          url: API_URL, method: "POST", signal: controller.signal, body,
          headers: { "content-type": "application/json", "x-api-key": apiKey!, "anthropic-version": "2023-06-01" },
        });
        pending.catch(() => undefined); // a late rejection after timeout is already handled
        res = await Promise.race([pending, timeout]);
      } catch (error) {
        if (error instanceof AiError) throw error;
        if (timedOut || controller.signal.aborted) {
          throw new AiError("LLM request timed out", "timeout", { retryable: true, attempts: attempt });
        }
        throw new AiError("LLM request failed (network)", "network", { retryable: true, attempts: attempt });
      } finally {
        if (timer) clearTimeout(timer);
      }

      meta.status = res.status;
      if (res.status < 200 || res.status >= 300) {
        // Error bodies are never read or logged: they may echo request content.
        retryAfterMs = parseRetryAfter(res.headers?.get("retry-after"), now());
        const { kind, retryable } = classifyHttpStatus(res.status);
        throw new AiError(`LLM request failed (${res.status})`, kind, { retryable, status: res.status, attempts: attempt });
      }

      let data: Record<string, unknown>;
      try {
        data = (await res.json()) as Record<string, unknown>;
      } catch {
        throw new AiError("LLM returned a non-JSON response", "invalid_output", { attempts: attempt });
      }
      const usage = (data.usage ?? undefined) as Record<string, unknown> | undefined;
      meta.inputTokens = tokenCount(usage?.input_tokens);
      meta.outputTokens = tokenCount(usage?.output_tokens);
      meta.cacheCreationInputTokens = tokenCount(usage?.cache_creation_input_tokens);
      meta.cacheReadInputTokens = tokenCount(usage?.cache_read_input_tokens);
      meta.estimatedCostUsd = estimateCost(config, usage);
      meta.stopReason = typeof data.stop_reason === "string" ? data.stop_reason : null;

      if (meta.stopReason === "max_tokens") {
        throw new AiError("LLM output was truncated (max_tokens)", "truncated", { attempts: attempt, stopReason: meta.stopReason });
      }
      if (meta.stopReason === "refusal") {
        throw new AiError("LLM refused the request", "refusal", { attempts: attempt, stopReason: meta.stopReason });
      }
      if (meta.stopReason !== null && meta.stopReason !== "end_turn" && meta.stopReason !== "stop_sequence") {
        throw new AiError("LLM stopped for an unexpected reason", "invalid_output", { attempts: attempt, stopReason: meta.stopReason });
      }

      const blocks = Array.isArray(data.content) ? data.content : [];
      const text = blocks
        .filter((c): c is { type: string; text?: string } => typeof c === "object" && c !== null)
        .filter((c) => c.type === "text" && typeof c.text === "string")
        .map((c) => c.text!)
        .join("");
      const cleaned = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
      let json: unknown;
      try {
        json = JSON.parse(cleaned);
      } catch {
        throw new AiError("LLM returned non-JSON output", "invalid_output", { attempts: attempt });
      }
      const parsed = opts.schema.safeParse(json);
      if (!parsed.success) throw new AiError("LLM output failed validation", "invalid_output", { attempts: attempt });

      meta.outcome = "success";
      logger({
        event: "llm_call", model: config.model, attempt, outcome: "success",
        latencyMs: Math.max(0, now() - attemptStartedAt), status: meta.status,
        inputTokens: meta.inputTokens, outputTokens: meta.outputTokens,
        estimatedCostUsd: meta.estimatedCostUsd, stopReason: meta.stopReason,
      });
      finish();
      return parsed.data;
    } catch (error) {
      const aiError = error instanceof AiError
        ? error
        : new AiError("LLM request failed", "provider", { attempts: attempt });
      lastError = aiError;
      const willRetry = aiError.retryable && attempt <= config.maxRetries;
      logger({
        event: "llm_call", model: config.model, attempt,
        outcome: willRetry ? "retry" : "error", errorKind: aiError.kind,
        latencyMs: Math.max(0, now() - attemptStartedAt), status: aiError.status ?? meta.status,
        inputTokens: meta.inputTokens, outputTokens: meta.outputTokens,
        estimatedCostUsd: meta.estimatedCostUsd, stopReason: meta.stopReason,
      });
      if (!willRetry) fail(aiError);
      await sleep(computeRetryDelay(attempt, config, random, retryAfterMs));
    }
  }
  return fail(lastError ?? new AiError("LLM request failed", "provider", { attempts: meta.attempts }));
}
