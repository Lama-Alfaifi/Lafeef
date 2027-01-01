"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { EmptyState, type EmptyVariant } from "./States";

export interface Column<T> { header: string; cell: (row: T) => React.ReactNode; className?: string }

/**
 * Ledger table: sticky header, ruled rows, horizontal scroll on small
 * screens (the region is focusable and labelled so keyboard users can scroll).
 * `caption` names the table for assistive tech when provided.
 */
export function DataTable<T>({
  columns, rows, rowKey, emptyTitle, emptyDescription, caption, emptyVariant,
}: { columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; emptyTitle?: string; emptyDescription?: string; caption?: string; emptyVariant?: EmptyVariant }) {
  const { t } = useI18n();
  if (rows.length === 0) return <EmptyState variant={emptyVariant} title={emptyTitle ?? t("ui.nothingYet")} description={emptyDescription} />;
  return (
    <div tabIndex={0} role="region" aria-label={caption ?? emptyTitle ?? t("ui.tableRegion")} className="overflow-x-auto rounded-card border border-line bg-surface shadow-card">
      <table className="min-w-full text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="bg-faint">
          <tr>
            {columns.map((c) => (
              <th key={c.header} scope="col" className={`whitespace-nowrap border-b-2 border-line px-4 py-3 text-start text-xs font-bold uppercase tracking-wide text-muted ${c.className ?? ""}`}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {rows.map((r) => (
            <tr key={rowKey(r)} className="transition duration-fast hover:bg-brass-50">
              {columns.map((c) => (
                <td key={c.header} className={`px-4 py-3 align-middle text-ink-800 ${c.className ?? ""}`}>{c.cell(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
