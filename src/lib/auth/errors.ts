import { currentLocale, translate, type Locale, type MessageKey } from "@/lib/i18n/core";

const KEYS: Record<string, MessageKey> = {
  "auth/invalid-credential": "err.auth.invalid-credential",
  "auth/wrong-password": "err.auth.invalid-credential",
  "auth/user-not-found": "err.auth.invalid-credential",
  "auth/email-already-in-use": "err.auth.email-already-in-use",
  "auth/weak-password": "err.auth.weak-password",
  "auth/invalid-email": "err.auth.invalid-email",
  "auth/too-many-requests": "err.auth.too-many-requests",
  "auth/network-request-failed": "err.auth.network-request-failed",
  "auth/user-disabled": "err.auth.user-disabled",
};

export function authErrorMessage(e: unknown, locale: Locale = currentLocale()): string {
  const code = (e as { code?: string })?.code;
  const key = code ? KEYS[code] : undefined;
  return translate(locale, key ?? "err.auth.generic");
}