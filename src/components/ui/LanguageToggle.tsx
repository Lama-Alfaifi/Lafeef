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
        "inline-flex min-h-11 items-center gap-2 rounded-control border border-line bg-surface px-3.5 text-sm font-bold text-ink-900 shadow-card transition duration-fast hover:border-brass-400 hover:bg-faint",
        className,
      )}
    >
      <GlobeIcon className="h-4 w-4 text-pine-700" />
      {next === "ar" ? "العربية" : "English"}
    </button>
  );
}
