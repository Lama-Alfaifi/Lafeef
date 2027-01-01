"use client";

import { EmptyState, Skeleton } from "@/components/ui/States";
import { useI18n } from "@/lib/i18n/I18nProvider";

/**
 * Frame for every chart: title, description/actions, loading/empty states.
 * Pass `summary` (plain-language takeaway) and/or let the chart component
 * render its own sr-only data table; colour is never the only carrier.
 */
export function ChartCard({
  title, description, actions, loading, empty, emptyText, summary, children,
}: { title: string; description?: string; actions?: React.ReactNode; loading?: boolean; empty?: boolean; emptyText?: string; summary?: string; children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
        <div className="min-w-0">
          <h2 className="break-words font-display text-2xl font-semibold leading-snug text-ink-900">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="w-full sm:w-auto">{actions}</div>}
      </div>
      {summary && <p className="mb-3 text-sm leading-relaxed text-muted">{summary}</p>}
      {loading ? <Skeleton className="h-60 w-full" /> : empty ? <EmptyState title={emptyText ?? t("chart.noData")} /> : children}
    </section>
  );
}
