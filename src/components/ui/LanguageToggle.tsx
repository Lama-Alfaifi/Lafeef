"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { otherLocale } from "@/lib/i18n/core";
import { cn } from "@/utils/format";
import { GlobeIcon } from "./Icon";

/** Switches ar/en; the label names the language you will get, in that language. */
export function LanguageToggle({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();
  const next = otherLocale(locale);
  return (
    <button
      type="button"
      onClick={() => setLocale(next)}
      aria-label={t("common.language")}
      lang={next}
      className={cn(
        "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-control border border-line bg-surface px-2.5 text-sm font-bold text-ink-900 transition duration-fast hover:border-muted hover:bg-faint sm:px-3.5",
        className,
      )}
    >
      <GlobeIcon className="h-4 w-4 text-pine-700" />
      <span className="hidden sm:inline">{next === "ar" ? "العربية" : "English"}</span>
    </button>
  );
}
