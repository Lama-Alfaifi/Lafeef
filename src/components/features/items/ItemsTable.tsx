"use client";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/ui/DataTable";
import type { EventAttendanceCount } from "@/lib/analytics/attendance";
import { checkInState } from "@/lib/checkin/window";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { formatDate } from "@/utils/format";

export interface ManagedItem {
  id: string;
  title: string;
  description: string;
  date: number;
  location?: string;
}

/** Presentational list for events/activities; data and mutations stay in ItemsManager. */
export function ItemsTable({
  isEvent, rows, stats, caption, emptyTitle, emptyDescription, searching, onEdit, onDelete, onScan,
}: {
  isEvent: boolean;
  rows: ManagedItem[];
  stats: Record<string, EventAttendanceCount>;
  caption: string;
  emptyTitle: string;
  emptyDescription: string;
  searching?: boolean;
  onEdit: (item: ManagedItem) => void;
  onDelete: (item: ManagedItem) => void;
  onScan: (item: ManagedItem) => void;
}) {
  const { t } = useI18n();
  return (
    <DataTable
      rows={rows}
      rowKey={(i) => i.id}
      caption={caption}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
      emptyVariant={searching ? "no-results" : "no-data"}
      columns={[
        {
          header: t("it.col.title"),
          cell: (i) => (
            <div className="min-w-0">
              <p dir="auto" className="break-words font-medium">{i.title}</p>
              {i.description && <p dir="auto" className="line-clamp-1 text-xs text-muted">{i.description}</p>}
            </div>
          ),
        },
        {
          header: t("it.col.date"),
          cell: (i) => (
            <span className="flex flex-wrap items-center gap-2">
              {formatDate(i.date)}
              {isEvent && (
                <Badge tone={i.date >= Date.now() ? "green" : "gray"}>
                  {i.date >= Date.now() ? t("ev.upcoming") : t("ev.past")}
                </Badge>
              )}
            </span>
          ),
        },
        ...(isEvent
          ? [
              { header: t("it.col.location"), cell: (i: ManagedItem) => <span dir="auto">{i.location || "—"}</span> },
              {
                header: t("it.col.attended"),
                cell: (i: ManagedItem) => (stats[i.id] ? `${stats[i.id]!.attended} / ${stats[i.id]!.rsvps}` : "0 / 0"),
              },
            ]
          : []),
        {
          header: t("it.col.actions"),
          cell: (i) => (
            <div className="flex flex-wrap gap-1">
              {isEvent && checkInState(i.date) === "open" && (
                <Button size="sm" onClick={() => onScan(i)} aria-label={t("it.checkinAria", { title: i.title })}>
                  {t("it.checkin")}
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => onEdit(i)} aria-label={t("it.editAria", { title: i.title })}>
                {t("common.edit")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onDelete(i)} aria-label={t("it.deleteAria", { title: i.title })}>
                {t("common.delete")}
              </Button>
            </div>
          ),
        },
      ]}
    />
  );
}
