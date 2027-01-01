"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { EmptyState, type EmptyVariant } from "./States";

export interface Column<T> { header: string; cell: (row: T) => React.ReactNode; className?: string }

/**
 * Plain table: quiet header, ruled rows, horizontal scroll on small
 * screens. The scroll region is LTR so RTL tables cannot expand the page;
 * the table itself keeps the locale direction.
 * screens (the region is focusable and labelled so keyboard users can scroll).
 * `caption` names the table for assistive tech when provided.
 */
export function DataTable<T>({
  columns, rows, rowKey, emptyTitle, emptyDescription, caption, emptyVariant,
}: { columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; emptyTitle?: string; emptyDescription?: string; caption?: string; emptyVariant?: EmptyVariant }) {
  const { t, locale } = useI18n();
  if (rows.length === 0) return <EmptyState variant={emptyVariant} title={emptyTitle ?? t("ui.nothingYet")} description={emptyDescription} />;
  return (
    <div dir="ltr" tabIndex={0} role="region" aria-label={caption ?? emptyTitle ?? t("ui.tableRegion")} className="w-full min-w-0 max-w-full overflow-x-auto overscroll-x-contain border-y border-line bg-surface [contain:inline-size]">
      <table dir={locale === "ar" ? "rtl" : "ltr"} className="w-full min-w-[34rem] text-sm sm:min-w-full">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.header} scope="col" className={`whitespace-nowrap border-b border-ink-900 px-3 py-3 sm:px-4 text-start text-sm font-semibold text-ink-900 ${c.className ?? ""}`}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {rows.map((r) => (
            <tr key={rowKey(r)} className="transition duration-fast hover:bg-faint">
              {columns.map((c) => (
                <td key={c.header} className={`max-w-56 px-3 py-3 align-middle text-ink-800 [overflow-wrap:anywhere] sm:px-4 ${c.className ?? ""}`}>{c.cell(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
