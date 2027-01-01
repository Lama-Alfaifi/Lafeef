import "server-only";
import { randomUUID } from "node:crypto";

/**
 * Structured logging + error-reporting hook.
 *
 * Conventions: one JSON object per line, `event` names are stable snake_case,
 * every request/operation carries an id, and fields are counts/ids/durations
 * only — never names, emails, response content, prompts, or secrets.
 * Error reporting is env-gated (`ERROR_WEBHOOK_URL`): when set, failures are
 * POSTed as JSON to that endpoint (any vendor/collector); when unset, only
 * the structured log line is emitted. Reporting never blocks or fails work.
 */

export type LogFields = Record<string, string | number | boolean | null | undefined>;

const SENSITIVE_KEY = /email|name|body|title|prompt|output|content|token|secret|password|authorization|cookie/i;

/** Drops sensitive-looking fields so callers cannot leak content by accident. */
export function sanitizeLogFields(fields: LogFields): LogFields {
  return Object.fromEntries(
    Object.entries(fields).filter(([key, value]) => value !== undefined && !SENSITIVE_KEY.test(key)),
  );
}

export function logEvent(event: string, fields: LogFields = {}, level: "info" | "warn" | "error" = "info"): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(), level, event, ...sanitizeLogFields(fields),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

/** Request id from the platform header when present, else a fresh id. */
export function requestId(req: Request): string {
  const incoming = req.headers.get("x-request-id")?.trim();
  return incoming && /^[A-Za-z0-9_-]{1,128}$/.test(incoming) ? incoming : randomUUID();
}

export interface ErrorReport {
  event: string;
  requestId?: string;
  route?: string;
  errorName: string;
  errorMessage: string;
  fields: LogFields;
}

let reporter: ((report: ErrorReport) => void) | null = null;

/** Test/vendor seam: replace the default env-gated webhook reporter. */
export function setErrorReporter(next: ((report: ErrorReport) => void) | null): void {
  reporter = next;
}

function defaultReport(report: ErrorReport): void {
  const url = process.env.ERROR_WEBHOOK_URL;
  if (!url) return;
  // Fire-and-forget with a short timeout; failures are logged, never thrown.
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 3000);
  fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ service: "lafeef", ...report }),
    signal: ctl.signal,
  }).catch(() => logEvent("error_report_failed", {}, "warn"))
    .finally(() => clearTimeout(timer));
}

/** Logs and (when configured) reports an error without sensitive content. */
export function reportError(
  event: string,
  error: unknown,
  context: { requestId?: string; route?: string; fields?: LogFields } = {},
): void {
  const report: ErrorReport = {
    event,
    requestId: context.requestId,
    route: context.route,
    errorName: error instanceof Error ? error.name : "UnknownError",
    // Messages are truncated; stack traces and payloads are never sent.
    errorMessage: (error instanceof Error ? error.message : "unknown error").slice(0, 300),
    fields: sanitizeLogFields(context.fields ?? {}),
  };
  logEvent(event, {
    requestId: report.requestId, route: report.route,
    errorName: report.errorName, ...report.fields,
  }, "error");
  try {
    (reporter ?? defaultReport)(report);
  } catch {
    // Reporting must never break the operation being reported on.
  }
}

/** In-process counters, exposed on the health endpoint for scraping/alerts. */
const counters = new Map<string, number>();

export function incrementCounter(name: string, by = 1): void {
  counters.set(name, (counters.get(name) ?? 0) + by);
}

export function counterSnapshot(): Record<string, number> {
  return Object.fromEntries([...counters.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

export function resetCounters(): void {
  counters.clear();
}
