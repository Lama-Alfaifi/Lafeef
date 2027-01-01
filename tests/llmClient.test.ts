import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AiError, classifyHttpStatus, computeRetryDelay, generateStructured, type LlmTransport, type LlmTransportResponse } from "@/lib/ai/client";
import { resolveLlmConfig } from "@/lib/ai/config";

const schema = z.object({ ok: z.boolean() });

function harness(transport: LlmTransport) {
  let clock = 1_000_000;
  const sleeps: number[] = [];
  const logs: Record<string, unknown>[] = [];
  const metas: unknown[] = [];
  return {
    sleeps, logs, metas,
    advance: (ms: number) => { clock += ms; },
    options: {
      system: "system", prompt: "prompt with SECRET-COMMENT-TEXT", schema, apiKey: "sk-test-secret",
      transport, now: () => clock, random: () => 0.5,
      sleep: async (ms: number) => { sleeps.push(ms); clock += ms; },
      logger: (entry: Record<string, unknown>) => logs.push(entry),
      onMeta: (meta: unknown) => metas.push(meta),
      config: { model: "test-model", timeoutMs: 1_000, maxRetries: 2, retryBaseMs: 500, retryMaxMs: 8_000, maxPromptChars: 30_000 },
    },
  };
}

const okResponse = (over: Record<string, unknown> = {}): LlmTransportResponse => ({
  status: 200,
  json: async () => ({
    content: [{ type: "text", text: "{\"ok\":true}" }],
    stop_reason: "end_turn",
    usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 200 },
    ...over,
  }),
});
const statusResponse = (status: number, retryAfter?: string): LlmTransportResponse => ({
  status,
  headers: { get: (name: string) => (name === "retry-after" ? retryAfter ?? null : null) },
  json: async () => { throw new Error("error body must not be read"); },
});

describe("LLM config", () => {
  it("defaults and clamps every knob; invalid values fall back", () => {
    expect(resolveLlmConfig({})).toMatchObject({ timeoutMs: 60_000, maxRetries: 2, maxComments: 60, maxCommentChars: 500, inputCostPerMTokUsd: null });
    const clamped = resolveLlmConfig({
      LLM_MODEL: " custom ", LLM_TIMEOUT_MS: "10", LLM_MAX_RETRIES: "99", LLM_MAX_PROMPT_CHARS: "999999999",
      LLM_MAX_COMMENTS: "0", LLM_INPUT_COST_PER_MTOK_USD: "3", LLM_OUTPUT_COST_PER_MTOK_USD: "-1",
    });
    expect(clamped).toMatchObject({ model: "custom", timeoutMs: 1_000, maxRetries: 5, maxPromptChars: 120_000, maxComments: 5, inputCostPerMTokUsd: 3, outputCostPerMTokUsd: null });
    expect(resolveLlmConfig({ LLM_TIMEOUT_MS: "abc" }).timeoutMs).toBe(60_000);
  });
  it("classifies statuses and computes jittered backoff", () => {
    expect(classifyHttpStatus(401)).toEqual({ kind: "auth", retryable: false });
    expect(classifyHttpStatus(429)).toEqual({ kind: "rate_limited", retryable: true });
    expect(classifyHttpStatus(400)).toEqual({ kind: "provider", retryable: false });
    expect(classifyHttpStatus(529)).toEqual({ kind: "provider", retryable: true });
    const cfg = { retryBaseMs: 500, retryMaxMs: 8_000 };
    expect(computeRetryDelay(1, cfg, () => 0.5)).toBe(250);
    expect(computeRetryDelay(2, cfg, () => 0.5)).toBe(500);
    expect(computeRetryDelay(9, cfg, () => 1)).toBe(8_000);
    expect(computeRetryDelay(1, cfg, () => 0.5, 3_000)).toBe(3_000);
    expect(computeRetryDelay(1, cfg, () => 0.5, 60_000)).toBe(8_000);
  });
});

describe("LLM client", () => {
  it("returns validated output and logs usage/cost/latency without content", async () => {
    const h = harness(async () => { h.advance(120); return okResponse(); });
    const out = await generateStructured({
      ...h.options,
      config: { ...h.options.config, inputCostPerMTokUsd: 3, outputCostPerMTokUsd: 15 },
    });
    expect(out).toEqual({ ok: true });
    expect(h.metas).toEqual([expect.objectContaining({
      outcome: "success", attempts: 1, latencyMs: 120, inputTokens: 1000, outputTokens: 500,
      estimatedCostUsd: 0.0111, stopReason: "end_turn", errorKind: null,
    })]);
    const logged = JSON.stringify(h.logs);
    expect(logged).not.toContain("SECRET-COMMENT-TEXT");
    expect(logged).not.toContain("sk-test-secret");
    expect(h.logs[0]).toMatchObject({ event: "llm_call", outcome: "success", inputTokens: 1000 });
  });

  it("retries transient 429/500 with Retry-After then backoff, then succeeds", async () => {
    const responses = [statusResponse(429, "2"), statusResponse(500), okResponse()];
    const transport = vi.fn(async () => responses.shift()!);
    const h = harness(transport);
    await expect(generateStructured(h.options)).resolves.toEqual({ ok: true });
    expect(transport).toHaveBeenCalledTimes(3);
    expect(h.sleeps).toEqual([2_000, 500]);
    expect(h.logs.map((l) => l.outcome)).toEqual(["retry", "retry", "success"]);
  });

  it("does not retry auth, bad-request, invalid, truncated or refused output", async () => {
    const cases: [LlmTransportResponse, string][] = [
      [statusResponse(401), "auth"],
      [statusResponse(400), "provider"],
      [okResponse({ content: [{ type: "text", text: "not json" }] }), "invalid_output"],
      [okResponse({ content: [{ type: "text", text: "{\"ok\":\"yes\"}" }] }), "invalid_output"],
      [okResponse({ stop_reason: "max_tokens" }), "truncated"],
      [okResponse({ stop_reason: "refusal" }), "refusal"],
      [okResponse({ stop_reason: "pause_turn" }), "invalid_output"],
    ];
    for (const [response, kind] of cases) {
      const transport = vi.fn(async () => response);
      const h = harness(transport);
      const error = await generateStructured(h.options).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(AiError);
      expect((error as AiError).kind).toBe(kind);
      expect((error as AiError).retryable).toBe(false);
      expect(transport).toHaveBeenCalledTimes(1);
      expect(h.sleeps).toEqual([]);
    }
  });

  it("times out per attempt, retries, and reports a classified error when exhausted", async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const h = harness(() => { calls++; return new Promise<LlmTransportResponse>(() => undefined); });
      const pending = generateStructured({ ...h.options, config: { ...h.options.config, timeoutMs: 100, maxRetries: 1 } });
      const assertion = expect(pending).rejects.toMatchObject({ kind: "timeout", retryable: true, attempts: 2 });
      await vi.advanceTimersByTimeAsync(100);
      await vi.advanceTimersByTimeAsync(0); // injected sleep resolves immediately
      await vi.advanceTimersByTimeAsync(100);
      await assertion;
      expect(calls).toBe(2);
      expect(h.sleeps).toEqual([250]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("retries network failures and fails closed on missing key or oversized prompt", async () => {
    let calls = 0;
    const flaky = harness(async () => {
      calls++;
      if (calls === 1) throw new Error("socket reset");
      return okResponse();
    });
    await expect(generateStructured(flaky.options)).resolves.toEqual({ ok: true });
    expect(flaky.sleeps).toEqual([250]);

    const transport = vi.fn(async () => okResponse());
    const noKey = harness(transport);
    await expect(generateStructured({ ...noKey.options, apiKey: "" })).rejects.toMatchObject({ kind: "config" });
    const big = harness(transport);
    await expect(generateStructured({ ...big.options, prompt: "x".repeat(31_000) })).rejects.toMatchObject({ kind: "input_too_large" });
    expect(transport).not.toHaveBeenCalled();
  });
});
