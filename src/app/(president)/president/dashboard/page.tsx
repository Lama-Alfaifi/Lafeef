"use client";

import Link from "next/link";
import { AsyncView } from "@/components/features/AsyncView";
import { ChartCard } from "@/components/features/ChartCard";
import { ClubGate } from "@/components/features/ClubGate";
import { MetricList } from "@/components/features/MetricList";
import { TrendChart } from "@/components/features/TrendChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { StatusBadge } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { StatCard, StatGrid } from "@/components/ui/Card";
import { SectionCard } from "@/components/ui/Section";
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
import { analyticsFreshness } from "@/utils/dates";
import { CHART_COLORS } from "@/utils/accent";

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
              <Alert tone="warning" title={pluralize(locale, pending, PLURALS.studentsWaiting)}
                action={<Link href="/president/requests" className={buttonClass("secondary", "sm")}>{t("dash.reviewRequests")}</Link>} />
            )}

            <StatGrid>
              <StatCard label={t("nav.members")} value={approved.length} />
              <StatCard label={t("dash.stat.newRequests")} value={pending} />
              <StatCard label={t("dash.stat.upcomingEvents")} value={events.filter((e) => e.startsAt >= now).length} />
              <StatCard label={t("dash.stat.openRecs")} value={openRecs.length} />
              <StatCard label={t("dash.stat.participation")} value={formatPercent(latest?.responseRate)} hint={latest ? `${t("dash.hint.members", { a: latest.responseCount, b: latest.eligibleMembers })} · ${latest.weekId}${analyticsFreshness(latest.weekId).stale ? ` · ${t("analytics.staleWeek", { week: latest.weekId })}` : ""}` : t("dash.hint.noData")} />
              <StatCard label={t("dash.stat.satisfaction")} value={formatScore(latest?.overallSatisfaction)} hint={latest ? `${delta === null ? "" : `${t("dash.hint.delta", { delta: `${delta >= 0 ? "+" : ""}${delta.toFixed(1)}` })}${prev ? ` · ${t("ins.vsWeek", { week: prev.weekId })}` : ""} · `}${latest.weekId}` : undefined} />
              <StatCard label={t("dash.stat.engagement")} value={score === null ? "—" : `${score}/100`} hint={latest ? `${t("dash.hint.engagement")} · ${latest.weekId}` : t("dash.hint.engagement")} />
              <StatCard label={t("dash.stat.respondedLast")} value={latest?.responseCount ?? "—"} hint={latest?.weekId} />
            </StatGrid>

            {analytics.length === 0 ? (
              <EmptyState title={t("dash.noPerf.title")} description={t("dash.noPerf.desc")} action={<Link href="/president/assessments" className={buttonClass("primary", "sm")}>{t("dash.noPerf.action")}</Link>} />
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                <ChartCard title={t("dash.chart.satisfaction")} empty={ready.length === 0} emptyText={t("dash.chart.notEnough")}>
                  <TrendChart rows={ready.map((a) => ({ week: a.weekId, satisfaction: a.overallSatisfaction }))} series={[{ key: "satisfaction", label: t("dash.series.satisfaction") }]} />
                </ChartCard>
                <ChartCard title={t("dash.chart.participation")} description={t("dash.chart.participationDesc")}>
                  <TrendChart rows={analytics.map((a) => ({ week: a.weekId, participation: Math.round(a.responseRate * 100) }))} series={[{ key: "participation", label: t("dash.series.participation"), color: CHART_COLORS[1] }]} max={100} />
                </ChartCard>
                <SectionCard title={t("dash.latest")} description={latest?.weekId}>
                  {latest ? <MetricList analytics={latest} /> : (
                    <EmptyState variant="below-threshold" title={t("dash.notEnoughShow")} description={t("privacy.below.desc")} />
                  )}
                </SectionCard>
                <SectionCard title={t("dash.stat.openRecs")}
                  actions={<Link href="/president/recommendations" className={buttonClass("ghost", "sm")}>{t("dash.viewAll")}</Link>}>
                  {openRecs.length === 0 ? <EmptyState title={t("dash.noOpenRecs")} /> : (
                    <ul className="divide-y divide-line">
                      {openRecs.slice(0, 3).map((r) => (
                        <li key={r.id} className="flex items-start justify-between gap-3 py-2.5">
                          <p dir="auto" className="line-clamp-2 text-sm text-ink-800">{r.recommendation}</p>
                          <StatusBadge status={r.status} />
                        </li>
                      ))}
                    </ul>
                  )}
                </SectionCard>
              </div>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
              <SectionCard title={t("dash.stat.upcomingEvents")}>
                {upcoming.length === 0 ? (
                  <EmptyState title={t("dash.noUpcoming")}
                    action={<Link href="/president/events" className={buttonClass("secondary", "sm")}>{t("dash.planOne")}</Link>} />
                ) : (
                  <ul className="divide-y divide-line">
                    {upcoming.map((e) => (
                      <li key={e.id} className="py-2.5"><p dir="auto" className="break-words text-sm font-medium text-ink-900">{e.title}</p><p dir="auto" className="mt-0.5 text-xs text-muted">{formatDate(e.startsAt)}{e.location ? ` · ${e.location}` : ""}</p></li>
                    ))}
                  </ul>
                )}
              </SectionCard>
              <SectionCard title={t("dash.newest")}
                actions={<Link href="/president/members" className={buttonClass("ghost", "sm")}>{t("dash.allMembers")}</Link>}>
                {recent.length === 0 ? <EmptyState title={t("dash.noMembers")} /> : (
                  <ul className="divide-y divide-line">
                    {recent.map((m) => (
                      <li key={m.userId} className="flex items-center justify-between py-2.5"><span dir="auto" className="min-w-0 break-words text-sm font-medium text-ink-900">{m.name}</span><span className="text-xs text-muted">{m.approvedAt ? formatDate(m.approvedAt) : ""}</span></li>
                    ))}
                  </ul>
                )}
              </SectionCard>
            </div>

            <nav aria-label={t("dash.quick")} className="flex flex-wrap gap-2">
              {QUICK_LINKS.map((l) => <Link key={l.href} href={l.href} className={buttonClass("secondary", "md")}>{t(l.key)}</Link>)}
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
          <PageHeader eyebrow={t("role.president")} title={club.name} description={t("dash.subtitle")} />
          <Dashboard club={club} />
        </>
      )}
    </ClubGate>
  );
}