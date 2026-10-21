"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { cn } from "@/utils/format";
import { pageWindow } from "@/utils/paginate";
import { ChevronIcon } from "./Icon";

/** Renders nothing when everything fits on one page. Pair with `usePagination`. */
export function Pagination({ page, pageCount, onChange, label }: { page: number; pageCount: number; onChange: (page: number) => void; label?: string }) {
  const { t, formatNumber } = useI18n();
  if (pageCount <= 1) return null;
  const btn = "flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-sm disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <nav aria-label={label ?? t("ui.pagination")} className="mt-4 flex items-center justify-center gap-1">
      <button type="button" className={cn(btn, "hover:bg-brand-50")} disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label={t("ui.prevPage")}>
        <ChevronIcon className="rotate-180" />
      </button>
      {pageWindow(page, pageCount).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} className="px-1 text-slate-400" aria-hidden="true">…</span>
        ) : (
          <button
            key={p}
            type="button"
            className={cn(btn, p === page ? "bg-brand-600 font-medium text-white" : "hover:bg-brand-50")}
            aria-current={p === page ? "page" : undefined}
            aria-label={t("ui.page", { n: p })}
            onClick={() => onChange(p)}
          >
            {formatNumber(p)}
          </button>
        ),
      )}
      <button type="button" className={cn(btn, "hover:bg-brand-50")} disabled={page >= pageCount} onClick={() => onChange(page + 1)} aria-label={t("ui.nextPage")}>
        <ChevronIcon />
      </button>
    </nav>
  );
}