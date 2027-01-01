"use client";

import { Card } from "@/components/ui/Card";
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
    <Card>
      <div className="ledger-rule mb-4 flex flex-wrap items-start justify-between gap-3 pb-3">
        <div className="min-w-0">
          <h2 className="break-words font-bold text-ink-900">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="w-full sm:w-auto">{actions}</div>}
      </div>
      {summary && <p className="mb-3 text-sm leading-relaxed text-muted">{summary}</p>}
      {loading ? <Skeleton className="h-60 w-full" /> : empty ? <EmptyState title={emptyText ?? t("chart.noData")} /> : children}
    </Card>
  );
}
