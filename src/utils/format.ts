import { currentLocale } from "@/lib/i18n/core";

const defaultDateLocale = () =>
  currentLocale() === "ar" ? "ar-u-nu-latn" : "en-GB";

export function formatScore(value: number | null | undefined, max = 5): string {
  return value == null ? "—" : `\u200e${value.toFixed(1)} / ${max}\u200e`;
}

export function formatPercent(ratio: number | null | undefined): string {
  return ratio == null ? "—" : `${Math.round(ratio * 100)}%`;
}

export function formatDate(ms: number, locale = defaultDateLocale()): string {
  return new Date(ms).toLocaleDateString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function initials(name: string): string {
  const all = name.split(/\s+/).filter(Boolean);
  const words = all.filter((w) => !["نادي", "club", "the"].includes(w.toLowerCase()));
  return (words.length ? words : all)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export function formatDateTime(ms: number, locale = defaultDateLocale()): string {
  return new Date(ms).toLocaleString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

