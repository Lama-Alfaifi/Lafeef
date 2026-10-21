"use client";

import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { useAsync } from "@/hooks/useAsync";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { getAnnouncementFeed } from "@/services/announcements";
import { formatDateTime } from "@/utils/format";

export default function NewsPage() {
  const { t } = useI18n();
  const { data, loading, error, reload } = useAsync(async () => (await getAnnouncementFeed()).announcements, []);
  const list = data ?? [];
  return (
    <>
      <PageHeader title={t("news.title")} description={t("news.desc")} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {list.length === 0 ? (
          <EmptyState title={t("news.empty.title")} description={t("news.empty.desc")} />
        ) : (
          <ul className="space-y-3">
            {list.map((a) => (
              <li key={a.id}>
                <Card>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="green">{a.clubName || t("club.fallback")}</Badge>
                    {a.pinned && <span className="text-xs font-bold text-sun-700">{t("news.pinned")}</span>}
                    <span className="text-xs text-slate-500">{formatDateTime(a.createdAt)}</span>
                  </div>
                  <p dir="auto" className="mt-2 font-semibold">{a.title}</p>
                  <p dir="auto" className="mt-1 whitespace-pre-line text-sm text-ink-700">{a.body}</p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </AsyncView>
    </>
  );
}