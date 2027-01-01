"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { TabPanel, Tabs } from "@/components/ui/Tabs";
import { EmptyState } from "@/components/ui/States";
import { SectionCard, SectionHeading } from "@/components/ui/Section";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { listCategories } from "@/services/categories";
import { listClubActivities, listClubEvents } from "@/services/clubItems";
import { getClub } from "@/services/clubs";
import { getMembership, requestToJoin, withdraw } from "@/services/memberships";
import { formatDate } from "@/utils/format";

export default function ClubProfilePage() {
  const { t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { toast } = useToast();
  const uid = user!.uid;
  const { data, loading, error, reload } = useAsync(async () => {
    const [club, membership, categories, events, activities] = await Promise.all([getClub(id), getMembership(id, uid), listCategories(), listClubEvents(id), listClubActivities(id)]);
    return { club, membership, category: categories.find((c) => c.id === club?.categoryId)?.name, events, activities };
  }, [id, uid]);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [tab, setTab] = useState("about");

  async function join() {
    setBusy(true);
    try {
      await requestToJoin(id);
      toast(t("cp.reqSent"), "success");
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }
  async function leave() {
    setBusy(true);
    try {
      await withdraw(id);
      toast(t("cp.done"), "success");
      setConfirm(false);
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AsyncView loading={loading} error={error} onRetry={reload}>
      {data && !data.club ? <EmptyState title={t("cp.notFound")} /> : data?.club && (() => {
        const { club, membership, category, events, activities } = data;
        const status = membership?.status;
        const now = Date.now();
        const upcoming = events.filter((e) => e.startsAt >= now).reverse();
        const past = events.filter((e) => e.startsAt < now);
        return (
          <>
            {club.coverUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img loading="lazy" decoding="async" src={club.coverUrl} alt="" className="mb-6 h-44 w-full rounded-arch border border-line object-cover shadow-card sm:h-60" />
            )}
            <PageHeader
              title={club.name}
              description={category}
              actions={
                club.status !== "active" ? <Badge>{t("cp.notAccepting")}</Badge>
                : status === "approved" ? <Button variant="secondary" onClick={() => setConfirm(true)}>{t("cp.leave")}</Button>
                : status === "pending" ? <Button variant="secondary" onClick={() => setConfirm(true)}>{t("cp.cancelReq")}</Button>
                : <Button loading={busy} onClick={join}>{status === "rejected" || status === "removed" ? t("cp.requestAgain") : t("cp.join")}</Button>
              }
            />
            {status && <p className="mb-4 flex flex-wrap items-center gap-2 text-sm font-medium text-muted">{t("cp.yourStatus")} <StatusBadge status={status} /></p>}
            <Tabs
              id="club"
              label={t("cp.sections")}
              value={tab}
              onChange={setTab}
              items={[
                { value: "about", label: t("cp.tab.about") },
                { value: "events", label: t("cp.tab.events"), count: upcoming.length },
                { value: "activities", label: t("cp.tab.activities"), count: activities.length },
              ]}
            />
            <TabPanel id="club" value="about" active={tab}>
              <div className="grid items-start gap-4 lg:grid-cols-3">
                <SectionCard title={t("cp.tab.about")} className="space-y-5 lg:col-span-2">
                  <p dir="auto" className="whitespace-pre-line break-words text-sm leading-relaxed text-muted">{club.description}</p>
                  {club.mission && <section><h3 className="font-bold text-ink-900">{t("cp.mission")}</h3><p dir="auto" className="mt-1 break-words text-sm leading-relaxed text-muted">{club.mission}</p></section>}
                  {club.goals.length > 0 && <section><h3 className="font-bold text-ink-900">{t("cp.goals")}</h3><ul className="mt-2 space-y-1.5 text-sm text-muted">{club.goals.map((g, i) => <li key={g} dir="auto" className="flex gap-2.5"><span aria-hidden="true" className="text-xs font-bold tabular-nums text-brass-700">{String(i + 1).padStart(2, "0")}</span>{g}</li>)}</ul></section>}
                </SectionCard>
                <SectionCard title={t("cp.contact")} className="space-y-2 text-sm">
                  {!club.location && !club.contact.email && !club.contact.phone && club.socialLinks.length === 0 && <p className="text-muted">{t("cp.noContact")}</p>}
                  {club.location && <p><span className="font-semibold text-muted">{t("cp.location")} </span><span dir="auto">{club.location}</span></p>}
                  {club.contact.email && <p><span className="font-semibold text-muted">{t("cp.email")} </span><span dir="ltr">{club.contact.email}</span></p>}
                  {club.contact.phone && <p><span className="font-semibold text-muted">{t("cp.phone")} </span><span dir="ltr">{club.contact.phone}</span></p>}
                  {club.socialLinks.map((l) => <p key={l.url}><a className="font-bold text-pine-700 underline-offset-4 hover:underline" href={l.url} target="_blank" rel="noopener noreferrer">{l.platform}</a></p>)}
                </SectionCard>
              </div>
            </TabPanel>
            <TabPanel id="club" value="events" active={tab}>
              <SectionHeading title={t("cp.upcoming")} />
              {upcoming.length === 0 ? <EmptyState title={t("cp.noUpcoming.title")} description={t("cp.noUpcoming.desc")} /> : (
                <ul className="divide-y divide-line rounded-card border border-line bg-surface px-5 shadow-card">{upcoming.map((e) => <li key={e.id} className="py-4"><p dir="auto" className="break-words font-bold text-ink-900">{e.title}</p><p dir="auto" className="mt-0.5 text-sm text-muted">{formatDate(e.startsAt)}{e.location ? ` · ${e.location}` : ""}</p>{e.description && <p dir="auto" className="mt-1 break-words text-sm leading-relaxed text-muted">{e.description}</p>}</li>)}</ul>
              )}
              {past.length > 0 && (
                <>
                  <div className="mt-8"><SectionHeading title={t("cp.past")} /></div>
                  <ul className="divide-y divide-line rounded-card border border-line bg-faint px-5">{past.slice(0, 5).map((e) => <li key={e.id} className="py-3.5"><p dir="auto" className="break-words font-semibold text-muted">{e.title}</p><p className="text-sm text-muted">{formatDate(e.startsAt)}</p></li>)}</ul>
                </>
              )}
            </TabPanel>
            <TabPanel id="club" value="activities" active={tab}>
              {activities.length === 0 ? <EmptyState title={t("cp.noAct.title")} description={t("cp.noAct.desc")} /> : (
                <ul className="divide-y divide-line rounded-card border border-line bg-surface px-5 shadow-card">{activities.slice(0, 10).map((a) => <li key={a.id} className="py-4"><p dir="auto" className="break-words font-bold text-ink-900">{a.title}</p><p className="mt-0.5 text-sm text-muted">{formatDate(a.occurredAt)}</p>{a.description && <p dir="auto" className="mt-1 break-words text-sm leading-relaxed text-muted">{a.description}</p>}</li>)}</ul>
              )}
            </TabPanel>
            <ConfirmDialog
              open={confirm} danger loading={busy} onCancel={() => setConfirm(false)} onConfirm={leave}
              title={status === "pending" ? t("cp.cancelTitle") : t("cp.leaveTitle")}
              message={status === "pending" ? t("cp.cancelMsg") : t("cp.leaveMsg")}
              confirmLabel={status === "pending" ? t("cp.cancelReq") : t("cp.leave")}
            />
          </>
        );
      })()}
    </AsyncView>
  );
}