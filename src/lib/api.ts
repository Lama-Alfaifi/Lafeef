import { auth } from "@/lib/firebase/client";
import { ApiError, toUserMessage } from "@/lib/errors";
import { currentLocale, translate } from "@/lib/i18n/core";
import { localizeServerMessage } from "@/lib/i18n/serverMessages";

async function authedFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const locale = currentLocale();
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new ApiError(translate(locale, "err.signedOut"), 401);
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { "content-type": "application/json", ...init.headers, authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError(translate(locale, "err.network"));
  }
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Server routes return curated messages ({ error }); known ones are translated, anything else gets a generic text.
    const message = typeof data === "object" && data !== null && "error" in data ? String((data as { error: unknown }).error) : "";
    throw new ApiError(message ? localizeServerMessage(message, locale) : translate(locale, "err.requestFailed"), res.status);
  }
  return data as T;
}

export const apiPost = <T = unknown>(path: string, body: unknown) =>
  authedFetch<T>(path, { method: "POST", body: JSON.stringify(body) });
export const apiGet = <T = unknown>(path: string) => authedFetch<T>(path);

/** Kept for existing call sites: always returns a user-safe message. */
export const errorMessage = toUserMessage;