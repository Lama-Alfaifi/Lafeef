"use client";

import { Card } from "@/components/ui/Card";
import { EmptyState, Skeleton } from "@/components/ui/States";
import { useI18n } from "@/lib/i18n/I18nProvider";

/**
 * Consistent frame for every chart: title, optional description/actions, and the three states.
 * `empty` shows an explanation instead of an empty plot (charts never render fake data).
 */
export function ChartCard({
  title, description, actions, loading, empty, emptyText, children,
}: { title: string; description?: string; actions?: React.ReactNode; loading?: boolean; empty?: boolean; emptyText?: string; children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-semibold text-ink-900">{title}</h2>
          {description && <p className="text-sm text-slate-500">{description}</p>}
        </div>
        {actions && <div className="w-full sm:w-auto">{actions}</div>}
      </div>
      {loading ? <Skeleton className="h-60 w-full" /> : empty ? <EmptyState title={emptyText ?? t("chart.noData")} /> : children}
    </Card>
  );
}