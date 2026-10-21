"use client";

import Link from "next/link";
import { AsyncView } from "@/components/features/AsyncView";
import { ChartCard } from "@/components/features/ChartCard";
import { ClubGate } from "@/components/features/ClubGate";
import { MetricList } from "@/components/features/MetricList";
import { TrendChart } from "@/components/features/TrendChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/ui/Badge";
import { Card, StatCard } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { useAsync } from "@/hooks/useAsync";
import { engagementScore } from "@/lib/analytics";
import type { MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { listClubEvents } from "@/services/clubItems";
import { listClubAnalytics, listClubRecommendations } from "@/services/insights";
import { listMemberRows } from "@/services/memberships";
import type { Club } from "@/types";
import { formatDate, formatPercent, formatScore } from "@/utils/format";
import { sortMembers } from "@/utils/members";

const QUICK_LINKS: { href: string; key: MessageKey }[] = [
  { href: "/president/requests", key: "nav.membershipRequests" },
  { href: "/president/events", key: "dash.quick.events" },
  { href: "/president/assessments", key: "nav.weeklyAssessments" },
  { href: "/president/insights", key: "nav.aiInsights" },
];

function Dashboard({ club }: { club: Club }) {
  const { t, locale } = useI18n();
  const { data, loading, error, reload } = useAsync(async () => {
    const [members, events, analytics, recs] = await Promise.all([
      listMemberRows(club.id), listClubEvents(club.id), listClubAnalytics(club.id), listClubRecommendations(club.id),
    ]);
    return { members, events, analytics, recs };
  }, [club.id]);

  return (
    <AsyncView loading={loading} error={error} onRetry={reload} rows={4}>
      {data && (() => {
        const { members, events, analytics, recs } = data;
        const approved = members.filter((m) => m.status === "approved");
        const pending = members.filter((m) => m.status === "pending").length;
        const recent = sortMembers(approved, "joined").slice(0, 5);
        const now = Date.now();
        const upcoming = events.filter((e) => e.startsAt >= now).reverse().slice(0, 4);
        const ready = analytics.filter((a) => !a.belowThreshold);
        const latest = ready.at(-1);
        const prev = ready.at(-2);
        const delta = latest && prev && latest.overallSatisfaction !== null && prev.overallSatisfaction !== null
          ? latest.overallSatisfaction - prev.overallSatisfaction : null;
        const score = latest ? engagementScore(latest.responseRate, latest.overallSatisfaction) : null;
        const openRecs = recs.filter((r) => r.status === "not_started" || r.status === "in_progress");
        return (
          <div className="space-y-6">
            {pending > 0 && (
              <Card className="flex flex-wrap items-center justify-between gap-3 border-brand-200 bg-brand-50">
                <span className="text-sm text-brand-900">{pluralize(locale, pending, PLURALS.studentsWaiting)}</span>
                <Link href="/president/requests" className="text-sm font-medium text-brand-700 underline">{t("dash.reviewRequests")}</Link>
              </Card>
            )}

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard label={t("nav.members")} value={approved.length} />
              <StatCard label={t("dash.stat.newRequests")} value={pending} />
              <StatCard label={t("dash.stat.upcomingEvents")} value={events.filter((e) => e.startsAt >= now).length} />
              <StatCard label={t("dash.stat.openRecs")} value={openRecs.length} />
              <StatCard label={t("dash.stat.participation")} value={formatPercent(latest?.responseRate)} hint={latest ? t("dash.hint.members", { a: latest.responseCount, b: latest.eligibleMembers }) : t("dash.hint.noData")} />
              <StatCard label={t("dash.stat.satisfaction")} value={formatScore(latest?.overallSatisfaction)} hint={delta === null ? undefined : t("dash.hint.delta", { delta: `${delta >= 0 ? "+" : ""}${delta.toFixed(1)}` })} />
              <StatCard label={t("dash.stat.engagement")} value={score === null ? "—" : `${score}/100`} hint={t("dash.hint.engagement")} />
              <StatCard label={t("dash.stat.respondedLast")} value={latest?.responseCount ?? "—"} />
            </div>

            {analytics.length === 0 ? (
              <EmptyState title={t("dash.noPerf.title")} description={t("dash.noPerf.desc")} action={<Link href="/president/assessments" className="text-sm font-medium text-brand-600 hover:underline">{t("dash.noPerf.action")}</Link>} />
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                <ChartCard title={t("dash.chart.satisfaction")} empty={ready.length === 0} emptyText={t("dash.chart.notEnough")}>
                  <TrendChart rows={ready.map((a) => ({ week: a.weekId, satisfaction: a.overallSatisfaction }))} series={[{ key: "satisfaction", label: t("dash.series.satisfaction") }]} />
                </ChartCard>
                <ChartCard title={t("dash.chart.participation")} description={t("dash.chart.participationDesc")}>
                  <TrendChart rows={analytics.map((a) => ({ week: a.weekId, participation: Math.round(a.responseRate * 100) }))} series={[{ key: "participation", label: t("dash.series.participation"), color: "#059669" }]} max={100} />
                </ChartCard>
                <Card>
                  <h2 className="mb-1 font-semibold">{t("dash.latest")} {latest && <span className="text-sm font-normal text-slate-400">· {latest.weekId}</span>}</h2>
                  {latest ? <MetricList analytics={latest} /> : <p className="text-sm text-slate-500">{t("dash.notEnoughShow")}</p>}
                </Card>
                <Card>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-semibold">{t("dash.stat.openRecs")}</h2>
                    <Link href="/president/recommendations" className="text-sm font-medium text-brand-600 hover:underline">{t("dash.viewAll")}</Link>
                  </div>
                  {openRecs.length === 0 ? <p className="text-sm text-slate-500">{t("dash.noOpenRecs")}</p> : (
                    <ul className="divide-y divide-brand-50">
                      {openRecs.slice(0, 3).map((r) => (
                        <li key={r.id} className="flex items-start justify-between gap-3 py-2.5">
                          <p dir="auto" className="line-clamp-2 text-sm text-ink-700">{r.recommendation}</p>
                          <StatusBadge status={r.status} />
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <h2 className="mb-3 font-semibold">{t("dash.stat.upcomingEvents")}</h2>
                {upcoming.length === 0 ? (
                  <p className="text-sm text-slate-500">{t("dash.noUpcoming")} <Link href="/president/events" className="text-brand-600 hover:underline">{t("dash.planOne")}</Link></p>
                ) : (
                  <ul className="divide-y divide-brand-50">
                    {upcoming.map((e) => (
                      <li key={e.id} className="py-2.5"><p dir="auto" className="text-sm font-medium">{e.title}</p><p dir="auto" className="text-xs text-slate-500">{formatDate(e.startsAt)}{e.location ? ` · ${e.location}` : ""}</p></li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-semibold">{t("dash.newest")}</h2>
                  <Link href="/president/members" className="text-sm font-medium text-brand-600 hover:underline">{t("dash.allMembers")}</Link>
                </div>
                {recent.length === 0 ? <p className="text-sm text-slate-500">{t("dash.noMembers")}</p> : (
                  <ul className="divide-y divide-brand-50">
                    {recent.map((m) => (
                      <li key={m.userId} className="flex items-center justify-between py-2.5"><span dir="auto" className="text-sm font-medium">{m.name}</span><span className="text-xs text-slate-500">{m.approvedAt ? formatDate(m.approvedAt) : ""}</span></li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>

            <nav aria-label={t("dash.quick")} className="flex flex-wrap gap-2">
              {QUICK_LINKS.map((l) => <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2 text-sm font-medium text-ink-700 ring-1 ring-brand-200 hover:bg-brand-50">{t(l.key)}</Link>)}
            </nav>
          </div>
        );
      })()}
    </AsyncView>
  );
}

export default function Page() {
  const { t } = useI18n();
  return (
    <ClubGate>
      {(club) => (
        <>
          <PageHeader title={club.name} description={t("dash.subtitle")} />
          <Dashboard club={club} />
        </>
      )}
    </ClubGate>
  );
}