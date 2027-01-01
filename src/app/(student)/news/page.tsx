"use client";

import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { PinIcon } from "@/components/ui/Icon";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { usePagedList } from "@/hooks/usePagedList";
import { LoadMoreButton } from "@/components/ui/LoadMoreButton";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { getAnnouncementFeedPage } from "@/services/announcements";
import { formatDateTime } from "@/utils/format";

export default function NewsPage() {
  const { t } = useI18n();
  const { items: list, loading, loadingMore, error, hasMore, loadMore, reload } =
    usePagedList((req) => getAnnouncementFeedPage(req), [], 30);
  return (
    <>
      <PageHeader title={t("news.title")} description={t("news.desc")} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {list.length === 0 ? (
          <EmptyState title={t("news.empty.title")} description={t("news.empty.desc")} />
        ) : (
          <ol className="relative space-y-4 border-s-2 border-line ps-5 sm:ps-7">
            {list.map((a) => (
              <li key={a.id} className="relative">
                <span aria-hidden="true" className="absolute -start-[27px] top-5 h-3 w-3 rounded-full border-2 border-canvas bg-brass-500 sm:-start-[35px]" />
                <Card className={a.pinned ? "border-brass-200 bg-brass-50" : undefined}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="green">{a.clubName || t("club.fallback")}</Badge>
                    {a.pinned && <Badge tone="yellow"><PinIcon className="h-3.5 w-3.5" />{t("news.pinned")}</Badge>}
                    <time className="text-xs font-medium text-muted">{formatDateTime(a.createdAt)}</time>
                  </div>
                  <h2 dir="auto" className="mt-2.5 break-words font-bold text-ink-900">{a.title}</h2>
                  <p dir="auto" className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-muted">{a.body}</p>
                </Card>
              </li>
            ))}
          </ol>
        )}
        <LoadMoreButton hasMore={hasMore} loading={loadingMore} onClick={loadMore} />
      </AsyncView>
    </>
  );
}