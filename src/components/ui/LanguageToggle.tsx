"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { otherLocale } from "@/lib/i18n/core";
import { cn } from "@/utils/format";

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
        "inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-ink-900 shadow-pill transition hover:-translate-y-0.5 hover:shadow-lift",
        className,
      )}
    >
      <span aria-hidden>🌐</span>
      {next === "ar" ? "عربي" : "English"}
    </button>
  );
}