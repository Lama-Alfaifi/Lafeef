"use client";

import Link from "next/link";
import { AsyncView } from "@/components/features/AsyncView";
import { ChartCard } from "@/components/features/ChartCard";
import { ClubGate } from "@/components/features/ClubGate";
import { MetricList } from "@/components/features/MetricList";
import { WeekRhythm } from "@/components/features/SemesterTableScene";
import { Avatar } from "@/components/ui/Avatar";
import { CountTicks, EvidenceTicks, ScoreScale } from "@/components/features/VisualIndex";
import { CalendarIcon, ClipboardIcon, FlagIcon, UsersIcon } from "@/components/ui/Icon";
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
          <div className="space-y-10">
            {pending > 0 && (
              <Alert tone="warning" title={pluralize(locale, pending, PLURALS.studentsWaiting)}
                action={<Link href="/president/requests" className={buttonClass("secondary", "sm")}>{t("dash.reviewRequests")}</Link>} />
            )}

            {/* Decision first: what needs the president, then the week's evidence. */}
            <section className="grid gap-x-10 gap-y-8 border-y-2 border-ink-900 py-6 lg:grid-cols-[1fr_1.2fr]">
              <div>
                <p className="text-sm text-muted">{t("dash.stat.satisfaction")}{latest ? <> · <span dir="ltr" className="tabular-nums">{latest.weekId}</span></> : null}</p>
                <p className="mt-1 font-display text-6xl font-semibold leading-none tabular-nums text-ink-900"><bdi>{formatScore(latest?.overallSatisfaction)}</bdi></p>
                <ScoreScale value={latest?.overallSatisfaction} label={`${t("dash.stat.satisfaction")} ${formatScore(latest?.overallSatisfaction)}`} className="mt-3" />
                <div className="mt-4" role="img" aria-label={`${t("dash.stat.participation")} ${formatPercent(latest?.responseRate)}`}>
                  <div className="flex items-baseline justify-between gap-3 text-sm"><span className="text-muted">{t("dash.stat.participation")}</span><span dir="ltr" className="font-semibold tabular-nums text-ink-900">{formatPercent(latest?.responseRate)}</span></div>
                  <EvidenceTicks ratio={latest?.responseRate} label={`${t("dash.stat.participation")} ${formatPercent(latest?.responseRate)}`} className="mt-2" />
                  {latest && <p dir="auto" className="mt-1.5 text-xs text-muted [unicode-bidi:plaintext]">{t("dash.hint.members", { a: latest.responseCount, b: latest.eligibleMembers })}{analyticsFreshness(latest.weekId).stale ? ` · ${t("analytics.staleWeek", { week: latest.weekId })}` : ""}</p>}
                </div>
                <div className="mt-4"><WeekRhythm active={upcoming.map((e) => new Date(e.startsAt).getDay())} label={t("dash.stat.upcomingEvents")} /></div>
              </div>
              <ul className="divide-y divide-line self-center">
                {[
                  { href: "/president/requests", label: t("dash.stat.newRequests"), value: pending, Icon: UsersIcon },
                  { href: "/president/recommendations", label: t("dash.stat.openRecs"), value: openRecs.length, Icon: FlagIcon },
                  { href: "/president/events", label: t("dash.stat.upcomingEvents"), value: events.filter((e) => e.startsAt >= now).length, Icon: CalendarIcon },
                  { href: "/president/members", label: t("nav.members"), value: approved.length, Icon: ClipboardIcon },
                ].map((r) => (
                  <li key={r.href}>
                    <Link href={r.href} className="flex min-h-11 items-center justify-between gap-4 py-2 text-[15px] font-medium text-ink-900 underline-offset-4 hover:underline">
                      <span className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-line bg-surface text-pine-800"><r.Icon className="h-[18px] w-[18px]" /></span><span className="min-w-0">{r.label}<span className="mt-1 block"><CountTicks value={r.value} label={`${r.label} ${r.value}`} /></span></span></span>
                      <span className="font-display text-3xl font-semibold leading-none tabular-nums">{r.value}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
            <StatGrid>
              <StatCard label={t("dash.stat.engagement")} value={score === null ? "—" : `${score}/100`} hint={latest ? `${t("dash.hint.engagement")} · ${latest.weekId}` : t("dash.hint.engagement")} />
              <StatCard label={t("dash.stat.respondedLast")} value={latest?.responseCount ?? "—"} hint={latest?.weekId} />
              <StatCard label={t("dash.stat.satisfaction")} value={formatScore(latest?.overallSatisfaction)} hint={latest ? `${delta === null ? "" : `${t("dash.hint.delta", { delta: `${delta >= 0 ? "+" : ""}${delta.toFixed(1)}` })}${prev ? ` · ${t("ins.vsWeek", { week: prev.weekId })}` : ""} · `}${latest.weekId}` : undefined} />
              <StatCard label={t("dash.stat.participation")} value={formatPercent(latest?.responseRate)} hint={latest?.weekId} />
            </StatGrid>

            {analytics.length === 0 ? (
              <EmptyState title={t("dash.noPerf.title")} description={t("dash.noPerf.desc")} action={<Link href="/president/assessments" className={buttonClass("primary", "sm")}>{t("dash.noPerf.action")}</Link>} />
            ) : (
              <div className="grid gap-x-10 gap-y-10 lg:grid-cols-2">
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

            <div className="grid gap-x-10 gap-y-10 lg:grid-cols-2">
              <SectionCard title={t("dash.stat.upcomingEvents")}>
                {upcoming.length === 0 ? (
                  <EmptyState title={t("dash.noUpcoming")}
                    action={<Link href="/president/events" className={buttonClass("secondary", "sm")}>{t("dash.planOne")}</Link>} />
                ) : (
                  <ul className="divide-y divide-line">
                    {upcoming.map((e) => (
                      <li key={e.id} className="flex gap-3 py-2.5"><span aria-hidden="true" className="w-9 shrink-0 border-s-2 border-brass-700 ps-2 font-display text-2xl font-semibold leading-none tabular-nums text-ink-900">{new Date(e.startsAt).getDate()}</span><span className="min-w-0"><p dir="auto" className="break-words text-sm font-medium text-ink-900">{e.title}</p><p dir="auto" className="mt-0.5 break-words text-xs text-muted">{formatDate(e.startsAt)}{e.location ? ` · ${e.location}` : ""}</p></span></li>
                    ))}
                  </ul>
                )}
              </SectionCard>
              <SectionCard title={t("dash.newest")}
                actions={<Link href="/president/members" className={buttonClass("ghost", "sm")}>{t("dash.allMembers")}</Link>}>
                {recent.length === 0 ? <EmptyState title={t("dash.noMembers")} /> : (
                  <ul className="divide-y divide-line">
                    {recent.map((m) => (
                      <li key={m.userId} className="flex items-center justify-between gap-3 py-2.5"><span className="flex min-w-0 items-center gap-2.5"><Avatar name={m.name} size="sm" /><span dir="auto" className="min-w-0 break-words text-sm font-medium text-ink-900">{m.name}</span></span><span className="shrink-0 text-xs text-muted">{m.approvedAt ? formatDate(m.approvedAt) : ""}</span></li>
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
          <PageHeader title={club.name} description={t("dash.subtitle")} />
          <Dashboard club={club} />
        </>
      )}
    </ClubGate>
  );
}