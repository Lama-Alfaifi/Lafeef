import { en, type MessageKey } from "./en";
import { ar } from "./ar";

export type Locale = "en" | "ar";
export type Params = Record<string, string | number>;
export type { MessageKey };

export const LOCALES: readonly Locale[] = ["en", "ar"];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "lafeef-locale";

const DICTS: Record<Locale, Record<MessageKey, string>> = { en, ar };

export function isLocale(v: unknown): v is Locale {
  return v === "en" || v === "ar";
}

export function dirOf(locale: Locale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}

/** Latin digits in Arabic too, so numbers match charts and tables. */
export function intlLocale(locale: Locale): string {
  return locale === "ar" ? "ar-u-nu-latn" : "en-US";
}

export function interpolate(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, k: string) =>
    k in params ? String(params[k]) : m,
  );
}

export function translate(locale: Locale, key: MessageKey, params?: Params): string {
  return interpolate(DICTS[locale][key] ?? en[key], params);
}

export function otherLocale(locale: Locale): Locale {
  return locale === "en" ? "ar" : "en";
}

/**
 * The language of the page right now. Used by code that has no React context (error messages, API client).
 * Falls back to English on the server and in tests.
 */
export function currentLocale(): Locale {
  if (typeof document === "undefined") return DEFAULT_LOCALE;
  const lang = document.documentElement.lang;
  return isLocale(lang) ? lang : DEFAULT_LOCALE;
}