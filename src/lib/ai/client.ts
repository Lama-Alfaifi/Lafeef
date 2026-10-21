import "server-only";
import { z } from "zod";
import { env, requireServerEnv } from "@/lib/env";

export class AiError extends Error {
  constructor(message: string, public readonly kind: "request" | "invalid_output") {
    super(message);
  }
}

/**
 * Calls the LLM and returns output validated against a zod schema.
 * Throws AiError on network failure or invalid JSON so callers can degrade gracefully.
 */
export async function generateStructured<T>(opts: {
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  maxTokens?: number;
}): Promise<T> {
  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": requireServerEnv("ANTHROPIC_API_KEY"),
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: env.llmModel,
        max_tokens: opts.maxTokens ?? 2000,
        system: `${opts.system}\n\nRespond with a single valid JSON object only. No prose, no markdown fences.`,
        messages: [{ role: "user", content: opts.prompt }],
      }),
    });
  } catch {
    throw new AiError("LLM request failed (network)", "request");
  }
  if (!res.ok) throw new AiError(`LLM request failed (${res.status})`, "request");

  const data = (await res.json()) as { content?: { type: string; text?: string }[] };
  const text = data.content?.find((c) => c.type === "text")?.text ?? "";
  const cleaned = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");

  let json: unknown;
  try {
    json = JSON.parse(cleaned);
  } catch {
    throw new AiError("LLM returned non-JSON output", "invalid_output");
  }
  const parsed = opts.schema.safeParse(json);
  if (!parsed.success) throw new AiError("LLM output failed validation", "invalid_output");
  return parsed.data;
}
