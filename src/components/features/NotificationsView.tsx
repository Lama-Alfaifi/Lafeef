"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { AssignmentsPanel } from "./AssignmentsPanel";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { LoadMoreButton } from "@/components/ui/LoadMoreButton";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { TabPanel, Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import type { MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { markAllRead, markRead, subscribeNotifications } from "@/services/notifications";
import type { AppNotification } from "@/types";
import { formatDateTime } from "@/utils/format";
import {
  filterNotifications, groupByRecency, NOTIFICATION_CATEGORIES, notificationCounts,
  type NotificationCategory, type NotificationFilter, type NotificationGroup,
} from "@/utils/notifications";

const CATEGORY_KEY: Record<NotificationCategory, MessageKey> = {
  membership: "notif.cat.membership",
  presidency: "notif.cat.presidency",
  assessment: "notif.cat.assessment",
  report: "notif.cat.report",
};

const GROUP_KEY: Record<NotificationGroup["label"], MessageKey> = {
  Today: "notif.group.today",
  Yesterday: "notif.group.yesterday",
  "Earlier this week": "notif.group.week",
  Earlier: "notif.group.earlier",
};

export function NotificationsView() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { t, locale } = useI18n();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [maxItems, setMaxItems] = useState(100);

  useEffect(() => {
    if (!user) return;
    return subscribeNotifications(user.uid, setItems, () => setError("load-failed"), maxItems);
  }, [user, maxItems]);

  async function read(id: string) {
    try {
      await markRead(id);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }
  async function readAll(list: AppNotification[]) {
    try {
      await markAllRead(list);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  if (!user) return null;
  const counts = items ? notificationCounts(items) : null;
  const groups = items ? groupByRecency(filterNotifications(items, filter), Date.now()) : [];
  return (
    <>
      <PageHeader
        title={t("notif.title")}
        actions={items && counts && counts.unread > 0 ? <Button variant="secondary" size="sm" onClick={() => readAll(items)}>{t("common.markAllRead")}</Button> : undefined}
      />
      <AssignmentsPanel uid={user.uid} />
      {error ? <ErrorState message={t("notif.loadFailed")} /> : items === null || counts === null ? <Skeleton className="h-24 w-full" /> : items.length === 0 ? (
        <EmptyState title={t("notif.empty.title")} description={t("notif.empty.desc")} />
      ) : (
        <>
          <Tabs
            id="notifs" label={t("notif.filterLabel")} value={filter} onChange={(v) => setFilter(v as NotificationFilter)}
            items={[
              { value: "all", label: t("notif.tab.all"), count: counts.all },
              { value: "unread", label: t("notif.tab.unread"), count: counts.unread },
              ...NOTIFICATION_CATEGORIES.filter((c) => counts[c.value] > 0).map((c) => ({ value: c.value, label: t(CATEGORY_KEY[c.value]), count: counts[c.value] })),
            ]}
          />
          <TabPanel id="notifs" value={filter} active={filter}>
            {groups.length === 0 ? (
              <EmptyState title={t("notif.group.empty.title")} description={filter === "unread" ? t("notif.group.empty.unread") : t("notif.group.empty.other")} />
            ) : (
              <div className="space-y-6">
                {groups.map((g) => (
                  <section key={g.label} aria-label={t(GROUP_KEY[g.label])}>
                    <h2 className="ledger-rule mb-3 pb-1.5 text-eyebrow uppercase text-muted">{t(GROUP_KEY[g.label])}</h2>
                    <ul className="space-y-2">
                      {g.items.map((n) => (
                        <li key={n.id}>
                          <Card className={n.read ? "" : "border-pine-200 bg-pine-50 shadow-[inset_3px_0_0_0_rgb(var(--brass-500))]"}>
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p dir="auto" className="flex items-center gap-2 font-bold text-ink-900">
                                  {!n.read && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-brass-500 ring-2 ring-brass-100" aria-hidden="true" />}
                                  {n.title}
                                  {!n.read && <span className="sr-only"> {t("notif.unreadSr")}</span>}
                                </p>
                                <p dir="auto" className="mt-0.5 text-sm leading-relaxed text-muted">{n.body}</p>
                                <p className="mt-1.5 text-xs text-muted" key={locale}>{formatDateTime(n.createdAt)}</p>
                              </div>
                              <div className="flex shrink-0 flex-col items-end gap-1 text-sm">
                                {n.link && <Link href={n.link} onClick={() => !n.read && read(n.id)} className="inline-flex min-h-9 items-center font-bold text-pine-700 underline-offset-4 hover:underline">{t("notif.open")}</Link>}
                                {!n.read && <button type="button" className="inline-flex min-h-9 items-center rounded-control px-1 font-medium text-muted underline-offset-4 hover:text-ink-900 hover:underline" onClick={() => read(n.id)}>{t("notif.markRead")}</button>}
                              </div>
                            </div>
                          </Card>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </TabPanel>
          <LoadMoreButton
            hasMore={items.length >= maxItems && maxItems < 500}
            onClick={() => setMaxItems((n) => Math.min(500, n + 100))}
          />
        </>
      )}
    </>
  );
}