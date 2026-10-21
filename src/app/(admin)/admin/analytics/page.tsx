"use client";

import { useMemo, useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { SimpleBarChart } from "@/components/features/BarChart";
import { ChartCard } from "@/components/features/ChartCard";
import { MetricCard } from "@/components/features/MetricCard";
import { TrendChart } from "@/components/features/TrendChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, StatCard } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { Select } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState } from "@/components/ui/States";
import { useAsync } from "@/hooks/useAsync";
import { usePagination } from "@/hooks/usePagination";
import { aggregateByWeek, latestPerClub } from "@/lib/analytics/university";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { listCategories } from "@/services/categories";
import { listClubs } from "@/services/clubs";
import { listAllAnalytics } from "@/services/insights";
import { formatPercent, formatScore } from "@/utils/format";
import { clubComparison, metricCards, weeklySeries } from "@/utils/metricView";

export default function AdminAnalyticsPage() {
  const { t, locale } = useI18n();
  const { data, loading, error, reload } = useAsync(async () => {
    const [analytics, clubs, categories] = await Promise.all([listAllAnalytics(), listClubs(), listCategories()]);
    return { analytics, clubs, categories };
  }, []);
  const [clubId, setClubId] = useState("");
  const [categoryId, setCategoryId] = useState("");

  const weeks = useMemo(() => aggregateByWeek(data?.analytics ?? []).reverse(), [data]);
  const pager = usePagination(weeks, 8);
  const comparison = useMemo(
    () => (data ? clubComparison(data.clubs, latestPerClub(data.analytics), categoryId) : []),
    [data, categoryId],
  );

  return (
    <>
      <PageHeader title={t("aa.title")} description={t("aa.desc")} />
      <AsyncView loading={loading} error={error} onRetry={reload} rows={4}>
        {!data || data.analytics.length === 0 ? <EmptyState title={t("aa.empty.title")} description={t("aa.empty.desc")} /> : (() => {
          const chrono = [...weeks].reverse();
          const last = chrono.at(-1);
          const club = data.clubs.find((c) => c.id === clubId);
          const clubRows = data.analytics.filter((a) => a.clubId === clubId).sort((a, b) => a.weekId.localeCompare(b.weekId));
          const clubReady = clubRows.filter((a) => !a.belowThreshold);
          const clubLatest = clubReady.at(-1);
          const cards = clubLatest ? metricCards(clubLatest) : [];
          const series = weeklySeries(clubRows);
          return (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard label={t("aa.stat.latest")} value={last?.weekId ?? "—"} hint={last ? t("aa.stat.reporting", { x: pluralize(locale, last.clubs, PLURALS.clubs) }) : undefined} />
                <StatCard label={t("aa.stat.responses")} value={last?.responses ?? "—"} />
                <StatCard label={t("aa.stat.participation")} value={formatPercent(last?.avgResponseRate)} hint={t("aa.stat.participationHint")} />
                <StatCard label={t("aa.stat.satisfaction")} value={formatScore(last?.avgSatisfaction)} hint={t("aa.stat.satisfactionHint")} />
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <ChartCard title={t("aa.chart.sat")} empty={chrono.every((w) => w.avgSatisfaction === null)} emptyText={t("aa.chart.notEnough")}>
                  <TrendChart rows={chrono.map((w) => ({ week: w.weekId, satisfaction: w.avgSatisfaction }))} series={[{ key: "satisfaction", label: t("aa.series.satisfaction") }]} />
                </ChartCard>
                <ChartCard title={t("aa.chart.part")} description={t("aa.chart.partDesc")}>
                  <TrendChart rows={chrono.map((w) => ({ week: w.weekId, participation: Math.round(w.avgResponseRate * 100) }))} series={[{ key: "participation", label: t("aa.series.participationPct"), color: "#059669" }]} max={100} />
                </ChartCard>
              </div>

              <ChartCard
                title={t("aa.cmp.title")}
                description={t("aa.cmp.desc")}
                empty={comparison.length === 0}
                emptyText={t("aa.cmp.empty")}
                actions={
                  <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label={t("aa.filterCategory")} className="max-w-xs">
                    <option value="">{t("aa.allCategories")}</option>
                    {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                }
              >
                <SimpleBarChart rows={comparison.map((c) => ({ name: c.name, value: c.satisfaction }))} label={t("aa.series.satisfaction")} color="#2563eb" />
              </ChartCard>

              <section>
                <h2 className="mb-2 font-semibold">{t("aa.weekly")}</h2>
                <DataTable
                  rows={pager.items} rowKey={(w) => w.weekId}
                  columns={[
                    { header: t("aa.col.week"), cell: (w) => w.weekId },
                    { header: t("aa.col.clubs"), cell: (w) => w.clubs },
                    { header: t("aa.col.responses"), cell: (w) => w.responses },
                    { header: t("aa.col.participation"), cell: (w) => formatPercent(w.avgResponseRate) },
                    { header: t("aa.col.satisfaction"), cell: (w) => formatScore(w.avgSatisfaction) },
                  ]}
                />
                <Pagination page={pager.page} pageCount={pager.pageCount} onChange={pager.setPage} label={t("aa.pages")} />
              </section>

              <section>
                <h2 className="mb-2 font-semibold">{t("aa.drill")}</h2>
                <Select className="mb-4 max-w-xs" value={clubId} onChange={(e) => setClubId(e.target.value)} aria-label={t("aa.clubAria")}>
                  <option value="">{t("aa.chooseClub")}</option>
                  {data.clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
                {club && (clubRows.length === 0 ? <EmptyState title={t("aa.noClubData")} /> : (
                  <div className="space-y-4">
                    <div className="grid gap-4 lg:grid-cols-2">
                      <ChartCard title={t("aa.clubSat", { club: club.name })} empty={series.every((s) => s.satisfaction === null)} emptyText={t("aa.chart.notEnough")}>
                        <TrendChart rows={series.map((s) => ({ week: s.week, satisfaction: s.satisfaction }))} series={[{ key: "satisfaction", label: club.name }]} />
                      </ChartCard>
                      <ChartCard title={t("aa.clubPart", { club: club.name })}>
                        <TrendChart rows={series.map((s) => ({ week: s.week, participation: s.participation }))} series={[{ key: "participation", label: t("aa.series.participationPct"), color: "#059669" }]} max={100} />
                      </ChartCard>
                    </div>
                    {cards.length > 0 ? (
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{cards.map((c) => <MetricCard key={c.metricKey} card={c} />)}</div>
                    ) : (
                      <Card><p className="text-sm text-slate-500">{t("aa.noMetrics")}</p></Card>
                    )}
                  </div>
                ))}
              </section>
            </div>
          );
        })()}
      </AsyncView>
    </>
  );
}