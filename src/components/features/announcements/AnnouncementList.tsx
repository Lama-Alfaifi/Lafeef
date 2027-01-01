"use client";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { Announcement } from "@/types/announcements";
import { formatDateTime } from "@/utils/format";

/** Presentational announcement list; paging/deletion stay in the container. */
export function AnnouncementList({
  items, onDelete,
}: {
  items: Announcement[];
  onDelete: (item: Announcement) => void;
}) {
  const { t } = useI18n();
  if (items.length === 0) {
    return <EmptyState title={t("news.empty.title")} description={t("ann.empty.desc")} />;
  }
  return (
    <ul className="space-y-3">
      {items.map((a) => (
        <li key={a.id}>
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p dir="auto" className="break-words font-semibold text-ink-900">{a.title}</p>
                  {a.pinned && <Badge tone="green">{t("news.pinned")}</Badge>}
                </div>
                <p className="mt-0.5 text-xs text-muted">{formatDateTime(a.createdAt)}</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => onDelete(a)} aria-label={t("it.deleteAria", { title: a.title })}>
                {t("common.delete")}
              </Button>
            </div>
            <p dir="auto" className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-ink-800">{a.body}</p>
          </Card>
        </li>
      ))}
    </ul>
  );
}
