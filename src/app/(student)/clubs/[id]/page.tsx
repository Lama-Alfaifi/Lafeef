"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { TabPanel, Tabs } from "@/components/ui/Tabs";
import { EmptyState } from "@/components/ui/States";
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
      await withdraw(id, uid);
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
              <img src={club.coverUrl} alt="" className="mb-6 h-40 w-full rounded-xl object-cover sm:h-56" />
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
            {status && <p className="mb-4 flex items-center gap-2 text-sm text-ink-700">{t("cp.yourStatus")} <StatusBadge status={status} /></p>}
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
              <div className="grid gap-4 lg:grid-cols-3">
                <Card className="space-y-4 lg:col-span-2">
                  <section><h2 className="font-semibold">{t("cp.tab.about")}</h2><p dir="auto" className="mt-1 whitespace-pre-line text-sm text-ink-700">{club.description}</p></section>
                  {club.mission && <section><h2 className="font-semibold">{t("cp.mission")}</h2><p dir="auto" className="mt-1 text-sm text-ink-700">{club.mission}</p></section>}
                  {club.goals.length > 0 && <section><h2 className="font-semibold">{t("cp.goals")}</h2><ul className="mt-1 list-disc ps-5 text-sm text-ink-700">{club.goals.map((g) => <li key={g} dir="auto">{g}</li>)}</ul></section>}
                </Card>
                <Card className="space-y-2 text-sm">
                  <h2 className="font-semibold">{t("cp.contact")}</h2>
                  {!club.location && !club.contact.email && !club.contact.phone && club.socialLinks.length === 0 && <p className="text-slate-500">{t("cp.noContact")}</p>}
                  {club.location && <p><span className="text-slate-500">{t("cp.location")} </span><span dir="auto">{club.location}</span></p>}
                  {club.contact.email && <p><span className="text-slate-500">{t("cp.email")} </span><span dir="ltr">{club.contact.email}</span></p>}
                  {club.contact.phone && <p><span className="text-slate-500">{t("cp.phone")} </span><span dir="ltr">{club.contact.phone}</span></p>}
                  {club.socialLinks.map((l) => <p key={l.url}><a className="text-brand-600 hover:underline" href={l.url} target="_blank" rel="noopener noreferrer">{l.platform}</a></p>)}
                </Card>
              </div>
            </TabPanel>
            <TabPanel id="club" value="events" active={tab}>
              <h2 className="mb-3 font-semibold">{t("cp.upcoming")}</h2>
              {upcoming.length === 0 ? <EmptyState title={t("cp.noUpcoming.title")} description={t("cp.noUpcoming.desc")} /> : (
                <ul className="space-y-2">{upcoming.map((e) => <li key={e.id}><Card><p dir="auto" className="font-medium">{e.title}</p><p className="text-sm text-slate-500">{formatDate(e.startsAt)}{e.location ? ` · ${e.location}` : ""}</p>{e.description && <p dir="auto" className="mt-1 text-sm text-ink-700">{e.description}</p>}</Card></li>)}</ul>
              )}
              {past.length > 0 && (
                <>
                  <h2 className="mb-3 mt-8 font-semibold text-ink-700">{t("cp.past")}</h2>
                  <ul className="space-y-2">{past.slice(0, 5).map((e) => <li key={e.id}><Card className="bg-mist-100"><p dir="auto" className="font-medium text-ink-700">{e.title}</p><p className="text-sm text-slate-500">{formatDate(e.startsAt)}</p></Card></li>)}</ul>
                </>
              )}
            </TabPanel>
            <TabPanel id="club" value="activities" active={tab}>
              {activities.length === 0 ? <EmptyState title={t("cp.noAct.title")} description={t("cp.noAct.desc")} /> : (
                <ul className="space-y-2">{activities.slice(0, 10).map((a) => <li key={a.id}><Card><p dir="auto" className="font-medium">{a.title}</p><p className="text-sm text-slate-500">{formatDate(a.occurredAt)}</p>{a.description && <p dir="auto" className="mt-1 text-sm text-ink-700">{a.description}</p>}</Card></li>)}</ul>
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