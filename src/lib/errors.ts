import { authErrorMessage } from "@/lib/auth/errors";
import { currentLocale, translate, type Locale, type MessageKey } from "@/lib/i18n/core";

/** An error whose message was written for end users (thrown by our own API client). */
export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** English text of the generic error (kept for tests and non-UI callers). */
export const GENERIC_ERROR = "Something went wrong. Please try again.";

const FIRESTORE_KEYS: Record<string, MessageKey> = {
  "permission-denied": "err.permission-denied",
  unauthenticated: "err.unauthenticated",
  unavailable: "err.unavailable",
  "deadline-exceeded": "err.deadline-exceeded",
  "not-found": "err.not-found",
  "already-exists": "err.already-exists",
  "resource-exhausted": "err.resource-exhausted",
  "failed-precondition": "err.failed-precondition",
  cancelled: "err.cancelled",
  aborted: "err.aborted",
};

/**
 * The only function that turns an unknown error into text shown to users, in the page's language.
 * Raw Firebase / network / runtime messages are never displayed; they are logged by callers.
 */
export function toUserMessage(e: unknown, locale: Locale = currentLocale()): string {
  if (e instanceof ApiError) return e.message;
  const code = typeof e === "object" && e !== null && "code" in e ? String((e as { code: unknown }).code) : "";
  if (code.startsWith("auth/")) return authErrorMessage(e, locale);
  const key = FIRESTORE_KEYS[code.replace(/^firestore\//, "")];
  if (key) return translate(locale, key);
  if (e instanceof TypeError && /fetch|network/i.test(e.message)) return translate(locale, "err.network");
  return translate(locale, "err.generic");
}