"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { cn } from "@/utils/format";
import { pageWindow } from "@/utils/paginate";
import { ChevronIcon } from "./Icon";

/** Renders nothing when everything fits on one page. Pair with `usePagination`. */
export function Pagination({ page, pageCount, onChange, label }: { page: number; pageCount: number; onChange: (page: number) => void; label?: string }) {
  const { t, formatNumber } = useI18n();
  if (pageCount <= 1) return null;
  const btn = "flex min-h-11 min-w-11 items-center justify-center rounded-control px-2 text-sm font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <nav aria-label={label ?? t("ui.pagination")} className="mt-4 flex items-center justify-center gap-1">
      <button type="button" className={cn(btn, "border border-line bg-surface hover:bg-faint")} disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label={t("ui.prevPage")}>
        <ChevronIcon className="rotate-180" />
      </button>
      {pageWindow(page, pageCount).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} className="px-1 text-muted" aria-hidden="true">…</span>
        ) : (
          <button
            key={p}
            type="button"
            className={cn(btn, p === page ? "bg-pine-700 font-bold text-white shadow-soft" : "border border-line bg-surface hover:bg-faint")}
            aria-current={p === page ? "page" : undefined}
            aria-label={t("ui.page", { n: p })}
            onClick={() => onChange(p)}
          >
            {formatNumber(p)}
          </button>
        ),
      )}
      <button type="button" className={cn(btn, "border border-line bg-surface hover:bg-faint")} disabled={page >= pageCount} onClick={() => onChange(page + 1)} aria-label={t("ui.nextPage")}>
        <ChevronIcon />
      </button>
    </nav>
  );
}