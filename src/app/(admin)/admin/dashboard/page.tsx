"use client";

import Link from "next/link";
import { useMemo } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { SimpleBarChart } from "@/components/features/BarChart";
import { ChartCard } from "@/components/features/ChartCard";
import { TrendChart } from "@/components/features/TrendChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { StatCard, StatGrid } from "@/components/ui/Card";
import { SectionCard, SectionHeading } from "@/components/ui/Section";
import { DataTable } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { useAsync } from "@/hooks/useAsync";
import { usePagination } from "@/hooks/usePagination";
import { aggregateByWeek, latestPerClub } from "@/lib/analytics/university";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { listAllAssignments } from "@/services/assignments";
import { listCategories } from "@/services/categories";
import { listClubs } from "@/services/clubs";
import { listAllAnalytics } from "@/services/insights";
import { listUsers } from "@/services/users";
import { listAllMemberships } from "@/services/memberships";
import { categoryBreakdown, clubsNeedingAttention, type AttentionReason } from "@/utils/adminStats";
import { formatPercent, formatScore } from "@/utils/format";
import { analyticsFreshness } from "@/utils/dates";
import { CHART_COLORS } from "@/utils/accent";
import { ClubIdentityMark, CountTicks, EvidenceTicks, ScoreScale } from "@/components/features/VisualIndex";
import { AlertIcon, ClipboardIcon, FlagIcon, UsersIcon } from "@/components/ui/Icon";

const REASON_KEY = {
  no_president: "adb.reason.no_president",
  nomination_pending: "adb.reason.nomination_pending",
  no_members: "adb.reason.no_members",
  low_participation: "adb.reason.low_participation",
} as const satisfies Record<AttentionReason, string>;

export default function AdminDashboard() {
  const { t, locale } = useI18n();
  const { data, loading, error, reload } = useAsync(async () => {
    const [clubs, users, analytics, memberships, categories, assignments] = await Promise.all([
      listClubs(), listUsers(), listAllAnalytics(), listAllMemberships(), listCategories(), listAllAssignments(),
    ]);
    return { clubs, users, analytics, categories, assignments, memberships };
  }, []);

  const view = useMemo(() => {
    if (!data) return null;
    const { clubs, analytics, categories, assignments, memberships } = data;
    const approved = memberships.filter((m) => m.status === "approved");
    const memberCount = new Map<string, number>();
    approved.forEach((m) => memberCount.set(m.clubId, (memberCount.get(m.clubId) ?? 0) + 1));
    const latest = latestPerClub(analytics);
    const pendingNominations = new Set(assignments.filter((a) => a.status === "pending").map((a) => a.clubId));
    return {
      approved, memberCount, latest,
      weeks: aggregateByWeek(analytics),
      byCategory: categoryBreakdown(clubs, categories, memberCount),
      attention: clubsNeedingAttention(clubs, pendingNominations, memberCount, latest),
    };
  }, [data]);

  const clubRows = useMemo(() => [...(data?.clubs ?? [])].sort((a, b) => (view?.memberCount.get(b.id) ?? 0) - (view?.memberCount.get(a.id) ?? 0)), [data, view]);
  const pager = usePagination(clubRows, 8);

  return (
    <>
      <PageHeader title={t("adb.title")} description={t("adb.desc")} />
      <AsyncView loading={loading} error={error} onRetry={reload} rows={4}>
        {data && view && (() => {
          const { clubs, users, memberships, categories } = data;
          const { approved, memberCount, latest, weeks, byCategory, attention } = view;
          const lastWeek = weeks.at(-1);
          return (
            <div className="space-y-10">
              <section className="grid gap-x-10 gap-y-8 border-y-2 border-ink-900 py-6 lg:grid-cols-[1fr_1.2fr]">
                <div>
                  <p className="text-sm text-muted">{t("adb.stat.satisfaction")}{lastWeek ? <> · <span dir="ltr" className="tabular-nums">{lastWeek.weekId}</span></> : null}</p>
                  <p className="mt-1 font-display text-6xl font-semibold leading-none tabular-nums text-ink-900"><bdi>{formatScore(lastWeek?.avgSatisfaction)}</bdi></p>
                  <ScoreScale value={lastWeek?.avgSatisfaction} label={`${t("adb.stat.satisfaction")} ${formatScore(lastWeek?.avgSatisfaction)}`} className="mt-3" />
                  <div className="mt-4" role="img" aria-label={`${t("adb.stat.completion")} ${formatPercent(lastWeek?.avgResponseRate)}`}>
                    <div className="flex items-baseline justify-between gap-3 text-sm"><span className="text-muted">{t("adb.stat.completion")}</span><span dir="ltr" className="font-semibold tabular-nums text-ink-900">{formatPercent(lastWeek?.avgResponseRate)}</span></div>
                    <EvidenceTicks ratio={lastWeek?.avgResponseRate} label={`${t("adb.stat.completion")} ${formatPercent(lastWeek?.avgResponseRate)}`} className="mt-2" />
                  </div>
                </div>
                <ul className="divide-y divide-line self-center">
                  {[
                    { href: "/admin/clubs", label: t("adb.attention"), value: attention.length, Icon: AlertIcon },
                    { href: "/admin/clubs", label: t("adb.stat.pending"), value: memberships.filter((m) => m.status === "pending").length, Icon: ClipboardIcon },
                    { href: "/admin/clubs", label: t("adb.stat.clubs"), value: clubs.length, Icon: FlagIcon },
                    { href: "/admin/users", label: t("adb.stat.members"), value: new Set(approved.map((m) => m.userId)).size, Icon: UsersIcon },
                  ].map((r, i) => (
                    <li key={`${r.href}-${i}`}>
                      <Link href={r.href} className="flex min-h-11 items-center justify-between gap-4 py-2 text-[15px] font-medium text-ink-900 underline-offset-4 hover:underline">
                        <span className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-line bg-surface text-pine-800"><r.Icon className="h-[18px] w-[18px]" /></span><span className="min-w-0">{r.label}<span className="mt-1 block"><CountTicks value={r.value} label={`${r.label} ${r.value}`} /></span></span></span>
                        <span className="font-display text-3xl font-semibold leading-none tabular-nums">{r.value}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
              <StatGrid>
                <StatCard label={t("adb.stat.clubs")} value={clubs.length} hint={t("adb.stat.clubsHint", { a: clubs.filter((c) => c.status === "active").length, b: categories.length })} />
                <StatCard label={t("adb.stat.students")} value={users.filter((u) => u.role !== "admin").length} />
                <StatCard label={t("adb.stat.members")} value={new Set(approved.map((m) => m.userId)).size} hint={t("adb.stat.membersHint", { a: approved.length })} />
                <StatCard label={t("adb.stat.pending")} value={memberships.filter((m) => m.status === "pending").length} />
              </StatGrid>

              <div className="grid gap-x-10 gap-y-10 lg:grid-cols-2">
                <ChartCard title={t("adb.chart.sat")} description={t("adb.chart.satDesc")} empty={weeks.every((w) => w.avgSatisfaction === null)} emptyText={t("adb.chart.appears")}>
                  <TrendChart rows={weeks.map((w) => ({ week: w.weekId, satisfaction: w.avgSatisfaction }))} series={[{ key: "satisfaction", label: t("adb.series.avgSat") }]} />
                </ChartCard>
                <ChartCard title={t("adb.chart.part")} description={t("adb.chart.partDesc")} empty={weeks.length === 0} emptyText={t("adb.chart.appears")}>
                  <TrendChart rows={weeks.map((w) => ({ week: w.weekId, participation: Math.round(w.avgResponseRate * 100) }))} series={[{ key: "participation", label: t("adb.series.partPct"), color: CHART_COLORS[1] }]} max={100} />
                </ChartCard>
                <ChartCard title={t("adb.chart.cat")} description={t("adb.chart.catDesc")} empty={byCategory.length === 0} emptyText={t("adb.chart.catEmpty")}>
                  <SimpleBarChart rows={byCategory.map((c) => ({ name: c.name, value: c.members }))} label={t("adb.chart.members")} />
                </ChartCard>
                <SectionCard title={t("adb.attention")} description={t("adb.attentionDesc")}
                  actions={<Link href="/admin/clubs" className={buttonClass("ghost", "sm")}>{t("adb.manage")}</Link>}>
                  {attention.length === 0 ? (
                    <Alert tone="success" title={t("adb.attentionNone")} />
                  ) : (
                    <ul className="divide-y divide-line">
                      {attention.slice(0, 6).map((a) => (
                        <li key={a.clubId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <span className="flex min-w-0 items-center gap-2.5"><ClubIdentityMark name={a.clubName} size="sm" /><span dir="auto" className="min-w-0 break-words text-sm font-medium text-ink-800">{a.clubName}</span></span>
                          <span className="flex flex-wrap gap-1">{a.reasons.map((r) => <Badge key={r} tone={r === "nomination_pending" ? "blue" : "yellow"}>{t(REASON_KEY[r])}</Badge>)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {attention.length > 6 && <p className="mt-2 text-xs text-muted">{t("adb.more", { x: pluralize(locale, attention.length - 6, PLURALS.clubs) })}</p>}
                </SectionCard>
              </div>

              <section>
                <SectionHeading title={t("adb.activity")} />
                <DataTable
                  rows={pager.items} rowKey={(c) => c.id} caption={t("adb.activity")} emptyTitle={t("adb.empty.title")} emptyDescription={t("adb.empty.desc")}
                  columns={[
                    { header: t("adb.col.club"), cell: (c) => <span className="flex items-center gap-2.5"><ClubIdentityMark name={c.name} logoUrl={c.logoUrl} size="sm" /><span dir="auto" className="break-words font-medium">{c.name}</span></span> },
                    { header: t("col.status"), cell: (c) => <StatusBadge status={c.status} /> },
                    { header: t("adb.col.members"), cell: (c) => <span className="flex items-center gap-2"><span className="tabular-nums">{memberCount.get(c.id) ?? 0}</span><CountTicks value={memberCount.get(c.id) ?? 0} label={`${c.name} ${memberCount.get(c.id) ?? 0}`} /></span> },
                    { header: t("adb.col.participation"), cell: (c) => { const a = latest.get(c.id); return a ? <span dir="ltr" className="tabular-nums">{formatPercent(a.responseRate)} · {a.weekId}</span> : "—"; } },
                    { header: t("adb.col.satisfaction"), cell: (c) => { const a = latest.get(c.id); return a ? <span className="flex flex-wrap items-center gap-2"><span dir="ltr" className="tabular-nums">{formatScore(a.overallSatisfaction)} · {a.weekId}</span>{analyticsFreshness(a.weekId).stale && <Badge tone="yellow">{t("analytics.staleWeek", { week: a.weekId })}</Badge>}</span> : "—"; } },
                  ]}
                />
                <Pagination page={pager.page} pageCount={pager.pageCount} onChange={pager.setPage} label={t("adb.pages")} />
              </section>
            </div>
          );
        })()}
      </AsyncView>
    </>
  );
}