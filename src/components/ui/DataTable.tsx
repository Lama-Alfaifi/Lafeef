"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { EmptyState } from "./States";

export interface Column<T> { header: string; cell: (row: T) => React.ReactNode; className?: string }

/** Responsive table: scrolls horizontally on small screens instead of breaking the layout. */
export function DataTable<T>({
  columns, rows, rowKey, emptyTitle, emptyDescription,
}: { columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; emptyTitle?: string; emptyDescription?: string }) {
  const { t } = useI18n();
  if (rows.length === 0) return <EmptyState title={emptyTitle ?? t("ui.nothingYet")} description={emptyDescription} />;
  return (
    <div className="overflow-x-auto rounded-2xl border-2 border-white bg-white shadow-card">
      <table className="min-w-full divide-y divide-brand-100 text-sm">
        <thead className="bg-brand-50">
          <tr>
            {columns.map((c) => (
              <th key={c.header} scope="col" className={`whitespace-nowrap px-4 py-3 text-start font-bold text-brand-700 ${c.className ?? ""}`}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-brand-50">
          {rows.map((r) => (
            <tr key={rowKey(r)} className="transition hover:bg-sun-50/70">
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