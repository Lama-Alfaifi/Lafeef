"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { cn } from "@/utils/format";
import { inputClass } from "./Field";
import { SearchIcon, XIcon } from "./Icon";

/** Controlled search box. `label` is required because there is no visible <label>. */
export function SearchInput({ value, onChange, label, placeholder, className }: { value: string; onChange: (value: string) => void; label: string; placeholder?: string; className?: string }) {
  const { t } = useI18n();
  return (
    <div className={cn("relative", className)}>
      <SearchIcon className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input
        type="search"
        dir="auto"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? t("ui.searchPlaceholder")}
        aria-label={label}
        className={cn(inputClass, "ps-9 pe-11 [&::-webkit-search-cancel-button]:hidden")}
      />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label={t("ui.clearSearch")} className="absolute end-1 top-1/2 flex min-h-9 min-w-9 -translate-y-1/2 items-center justify-center rounded-control text-muted hover:bg-faint hover:text-ink-900">
          <XIcon className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}