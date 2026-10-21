"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { TabPanel, Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import type { MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { listMyPendingAssignments, respondToAssignment } from "@/services/assignments";
import { getClub } from "@/services/clubs";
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

/** Pending president nominations: accept/decline happens here (server route changes the role). */
function AssignmentsPanel({ uid }: { uid: string }) {
  const { toast } = useToast();
  const { t } = useI18n();
  const { data, reload } = useAsync(async () => {
    const list = await listMyPendingAssignments(uid);
    return Promise.all(list.map(async (a) => ({ a, club: await getClub(a.clubId) })));
  }, [uid]);
  const [busy, setBusy] = useState<string | null>(null);
  if (!data?.length) return null;

  async function respond(id: string, accept: boolean) {
    setBusy(id);
    try {
      await respondToAssignment(id, accept);
      toast(accept ? t("notif.assign.accepted") : t("notif.assign.declined"), "success");
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mb-6 space-y-3">
      {data.map(({ a, club }) => (
        <Card key={a.id} className="border-brand-200 bg-brand-50">
          <p dir="auto" className="font-medium">
            {club ? t("notif.assign.nominated", { club: club.name }) : t("notif.assign.nominatedNoName")}
          </p>
          <p className="mt-1 text-sm text-ink-700">{t("notif.assign.hint")}</p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" loading={busy === a.id} onClick={() => respond(a.id, true)}>{t("notif.assign.accept")}</Button>
            <Button size="sm" variant="secondary" disabled={busy === a.id} onClick={() => respond(a.id, false)}>{t("notif.assign.decline")}</Button>
          </div>
        </Card>
      ))}
    </div>
  );
}

export function NotificationsView() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { t, locale } = useI18n();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<NotificationFilter>("all");

  useEffect(() => {
    if (!user) return;
    return subscribeNotifications(user.uid, setItems, () => setError("load-failed"));
  }, [user]);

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
                    <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t(GROUP_KEY[g.label])}</h2>
                    <ul className="space-y-2">
                      {g.items.map((n) => (
                        <li key={n.id}>
                          <Card className={n.read ? "" : "border-brand-200 bg-brand-50/50"}>
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p dir="auto" className="flex items-center gap-2 font-medium">
                                  {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-brand-600" aria-hidden="true" />}
                                  {n.title}
                                  {!n.read && <span className="sr-only"> {t("notif.unreadSr")}</span>}
                                </p>
                                <p dir="auto" className="text-sm text-ink-700">{n.body}</p>
                                <p className="mt-1 text-xs text-slate-400" key={locale}>{formatDateTime(n.createdAt)}</p>
                              </div>
                              <div className="flex shrink-0 flex-col items-end gap-1 text-sm">
                                {n.link && <Link href={n.link} onClick={() => !n.read && read(n.id)} className="text-brand-600 hover:underline">{t("notif.open")}</Link>}
                                {!n.read && <button type="button" className="text-slate-500 hover:text-ink-800" onClick={() => read(n.id)}>{t("notif.markRead")}</button>}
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
        </>
      )}
    </>
  );
}