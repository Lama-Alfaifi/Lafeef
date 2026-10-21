"use client";

import Link from "next/link";
import { collection, getDocs } from "firebase/firestore";
import { useMemo } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { SimpleBarChart } from "@/components/features/BarChart";
import { ChartCard } from "@/components/features/ChartCard";
import { TrendChart } from "@/components/features/TrendChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Card, StatCard } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { useAsync } from "@/hooks/useAsync";
import { usePagination } from "@/hooks/usePagination";
import { aggregateByWeek, latestPerClub } from "@/lib/analytics/university";
import { db } from "@/lib/firebase/client";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { listAllAssignments } from "@/services/assignments";
import { listCategories } from "@/services/categories";
import { listClubs } from "@/services/clubs";
import { listAllAnalytics } from "@/services/insights";
import { listUsers } from "@/services/users";
import type { ClubMembership } from "@/types";
import { categoryBreakdown, clubsNeedingAttention, type AttentionReason } from "@/utils/adminStats";
import { formatPercent, formatScore } from "@/utils/format";

const REASON_KEY = {
  no_president: "adb.reason.no_president",
  nomination_pending: "adb.reason.nomination_pending",
  no_members: "adb.reason.no_members",
  low_participation: "adb.reason.low_participation",
} as const satisfies Record<AttentionReason, string>;

export default function AdminDashboard() {
  const { t, locale } = useI18n();
  const { data, loading, error, reload } = useAsync(async () => {
    const [clubs, users, analytics, memSnap, categories, assignments] = await Promise.all([
      listClubs(), listUsers(), listAllAnalytics(), getDocs(collection(db, "club_memberships")), listCategories(), listAllAssignments(),
    ]);
    return { clubs, users, analytics, categories, assignments, memberships: memSnap.docs.map((d) => d.data() as ClubMembership) };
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
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
                <StatCard label={t("adb.stat.clubs")} value={clubs.length} hint={t("adb.stat.clubsHint", { a: clubs.filter((c) => c.status === "active").length, b: categories.length })} />
                <StatCard label={t("adb.stat.students")} value={users.filter((u) => u.role !== "admin").length} />
                <StatCard label={t("adb.stat.members")} value={new Set(approved.map((m) => m.userId)).size} hint={t("adb.stat.membersHint", { a: approved.length })} />
                <StatCard label={t("adb.stat.pending")} value={memberships.filter((m) => m.status === "pending").length} />
                <StatCard label={t("adb.stat.completion")} value={formatPercent(lastWeek?.avgResponseRate)} hint={lastWeek?.weekId ?? t("adb.stat.noData")} />
                <StatCard label={t("adb.stat.satisfaction")} value={formatScore(lastWeek?.avgSatisfaction)} hint={t("adb.stat.satisfactionHint")} />
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <ChartCard title={t("adb.chart.sat")} description={t("adb.chart.satDesc")} empty={weeks.every((w) => w.avgSatisfaction === null)} emptyText={t("adb.chart.appears")}>
                  <TrendChart rows={weeks.map((w) => ({ week: w.weekId, satisfaction: w.avgSatisfaction }))} series={[{ key: "satisfaction", label: t("adb.series.avgSat") }]} />
                </ChartCard>
                <ChartCard title={t("adb.chart.part")} description={t("adb.chart.partDesc")} empty={weeks.length === 0} emptyText={t("adb.chart.appears")}>
                  <TrendChart rows={weeks.map((w) => ({ week: w.weekId, participation: Math.round(w.avgResponseRate * 100) }))} series={[{ key: "participation", label: t("adb.series.partPct"), color: "#059669" }]} max={100} />
                </ChartCard>
                <ChartCard title={t("adb.chart.cat")} description={t("adb.chart.catDesc")} empty={byCategory.length === 0} emptyText={t("adb.chart.catEmpty")}>
                  <SimpleBarChart rows={byCategory.map((c) => ({ name: c.name, value: c.members }))} label={t("adb.chart.members")} />
                </ChartCard>
                <Card>
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-semibold text-ink-900">{t("adb.attention")}</h2>
                      <p className="text-sm text-slate-500">{t("adb.attentionDesc")}</p>
                    </div>
                    <Link href="/admin/clubs" className="text-sm font-medium text-brand-600 hover:underline">{t("adb.manage")}</Link>
                  </div>
                  {attention.length === 0 ? (
                    <p className="rounded-lg bg-mint-50 px-3 py-3 text-sm text-mint-700">{t("adb.attentionNone")}</p>
                  ) : (
                    <ul className="divide-y divide-brand-50">
                      {attention.slice(0, 6).map((a) => (
                        <li key={a.clubId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <span dir="auto" className="text-sm font-medium text-ink-800">{a.clubName}</span>
                          <span className="flex flex-wrap gap-1">{a.reasons.map((r) => <Badge key={r} tone={r === "nomination_pending" ? "blue" : "yellow"}>{t(REASON_KEY[r])}</Badge>)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {attention.length > 6 && <p className="mt-2 text-xs text-slate-500">{t("adb.more", { x: pluralize(locale, attention.length - 6, PLURALS.clubs) })}</p>}
                </Card>
              </div>

              <section>
                <h2 className="mb-2 font-semibold">{t("adb.activity")}</h2>
                <DataTable
                  rows={pager.items} rowKey={(c) => c.id} emptyTitle={t("adb.empty.title")} emptyDescription={t("adb.empty.desc")}
                  columns={[
                    { header: t("adb.col.club"), cell: (c) => <span dir="auto" className="font-medium">{c.name}</span> },
                    { header: t("col.status"), cell: (c) => <StatusBadge status={c.status} /> },
                    { header: t("adb.col.members"), cell: (c) => memberCount.get(c.id) ?? 0 },
                    { header: t("adb.col.participation"), cell: (c) => formatPercent(latest.get(c.id)?.responseRate) },
                    { header: t("adb.col.satisfaction"), cell: (c) => formatScore(latest.get(c.id)?.overallSatisfaction) },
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