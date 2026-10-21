"use client";

import { useMemo, useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { SimpleBarChart } from "@/components/features/BarChart";
import { ChartCard } from "@/components/features/ChartCard";
import { ClubGate } from "@/components/features/ClubGate";
import { MetricCard } from "@/components/features/MetricCard";
import { TrendChart } from "@/components/features/TrendChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Card, StatCard } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { Select } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState } from "@/components/ui/States";
import { useAsync } from "@/hooks/useAsync";
import { usePagination } from "@/hooks/usePagination";
import { summarizeAttendance } from "@/lib/analytics/attendance";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { getClubEventAttendance } from "@/services/attendance";
import { listClubEvents } from "@/services/clubItems";
import { listClubAnalytics } from "@/services/insights";
import { formatPercent, formatScore } from "@/utils/format";
import {
  extremes,
  metricCards,
  ratingDistribution,
  weeklySeries,
} from "@/utils/metricView";
import { ExportReportButton } from "@/components/features/ExportReportButton";
import type { Club } from "@/types";

function Analytics({ club }: { club: Club }) {
  const clubId = club.id;
  const { t, locale } = useI18n();
  const { data, loading, error, reload } = useAsync(
    () => listClubAnalytics(clubId),
    [clubId]
  );

  // Attendance is an add-on: if it fails to load, the rest of the page is unaffected.
  const attendance = useAsync(async () => {
    const [events, att] = await Promise.all([
      listClubEvents(clubId),
      getClubEventAttendance(clubId),
    ]);

    return summarizeAttendance(
      events.map((e) => ({ id: e.id, startsAt: e.startsAt })),
      att.stats
    );
  }, [clubId]);

  const [picked, setPicked] = useState<string[]>([]);
  const [distKey, setDistKey] = useState("");
  const newestFirst = useMemo(() => [...(data ?? [])].reverse(), [data]);
  const pager = usePagination(newestFirst, 8);
  const att = attendance.data;

  return (
    <AsyncView loading={loading} error={error} onRetry={reload} rows={4}>
      {!data || data.length === 0 ? (
        <EmptyState
          title={t("an.empty.title")}
          description={t("an.empty.desc")}
        />
      ) : (
        (() => {
          const ready = data.filter((a) => !a.belowThreshold);
          const latestAny = data.at(-1)!;
          const latest = ready.at(-1);
          const cards = latest ? metricCards(latest) : [];
          const { strongest, weakest } = extremes(cards);
          const series = weeklySeries(data);
          const labels = new Map<string, string>();

          ready.forEach((a) =>
            a.metrics.forEach((m) => labels.set(m.metricKey, m.label))
          );

          const keys = [...labels.keys()];
          const active = (
            picked.length
              ? picked
              : ["overall_satisfaction"]
                  .filter((k) => labels.has(k))
                  .concat(
                    keys
                      .filter((k) => k !== "overall_satisfaction")
                      .slice(0, 2)
                  )
          ).slice(0, 5);

          const trendRows = ready.map((a) => ({
            week: a.weekId,
            ...Object.fromEntries(
              a.metrics.map((m) => [m.metricKey, m.average])
            ),
          }));

          const distMetric = latest?.metrics.find(
            (m) => m.metricKey === (distKey || cards[0]?.metricKey)
          );

          const dist = distMetric ? ratingDistribution(distMetric) : [];
          const satisfactionDelta = latest
            ? latest.trends["overall_satisfaction"]?.change
            : undefined;

          return (
            <div className="space-y-6">
              {latestAny.belowThreshold && (
                <>
                  <div className="flex justify-end">
                    <ExportReportButton
                      clubId={club.id}
                      clubName={club.name}
                      analytics={data}
                      attendance={att}
                    />
                  </div>

                  <Alert
                    tone="warning"
                    title={t("an.hidden.title", {
                      week: latestAny.weekId,
                    })}
                  >
                    {t("an.hidden.body", {
                      members: pluralize(
                        locale,
                        latestAny.responseCount,
                        PLURALS.membersResponded
                      ),
                    })}
                  </Alert>
                </>
              )}

              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard
                  label={t("an.stat.participation")}
                  value={formatPercent(latestAny.responseRate)}
                  hint={`${t("dash.hint.members", {
                    a: latestAny.responseCount,
                    b: latestAny.eligibleMembers,
                  })} · ${latestAny.weekId}`}
                />

                <StatCard
                  label={t("an.stat.overall")}
                  value={formatScore(latest?.overallSatisfaction)}
                  hint={
                    satisfactionDelta === undefined
                      ? latest?.weekId
                      : t("dash.hint.delta", {
                          delta: `${
                            satisfactionDelta >= 0 ? "+" : ""
                          }${satisfactionDelta.toFixed(1)}`,
                        })
                  }
                />

                <StatCard
                  label={t("an.stat.strongest")}
                  value={strongest ? strongest.current.toFixed(1) : "—"}
                  hint={strongest?.label}
                />

                <StatCard
                  label={t("an.stat.lowest")}
                  value={weakest ? weakest.current.toFixed(1) : "—"}
                  hint={
                    weakest?.label ??
                    (strongest ? t("an.hint.onlyOne") : undefined)
                  }
                />
              </div>

              {att && att.rate !== null && (
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  <StatCard
                    label={t("an.stat.attendance")}
                    value={formatPercent(att.rate)}
                    hint={t("an.hint.attendance", {
                      attended: att.attended,
                      rsvps: att.rsvps,
                      events: pluralize(
                        locale,
                        att.eventsMeasured,
                        PLURALS.finishedEvents
                      ),
                    })}
                  />
                </div>
              )}

              {cards.length > 0 && (
                <section aria-labelledby="metrics-heading">
                  <h2 id="metrics-heading" className="mb-3 font-semibold">
                    {t("an.metrics", { week: latest!.weekId })}
                  </h2>

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {cards.map((c) => (
                      <MetricCard key={c.metricKey} card={c} />
                    ))}
                  </div>
                </section>
              )}

              <div className="grid gap-4 lg:grid-cols-2">
                <ChartCard
                  title={t("dash.chart.participation")}
                  description={t("dash.chart.participationDesc")}
                >
                  <TrendChart
                    rows={series.map((s) => ({
                      week: s.week,
                      participation: s.participation,
                    }))}
                    series={[
                      {
                        key: "participation",
                        label: t("dash.series.participation"),
                        color: "#059669",
                      },
                    ]}
                    max={100}
                  />
                </ChartCard>

                <ChartCard
                  title={t("an.chart.overall")}
                  empty={series.every((s) => s.satisfaction === null)}
                  emptyText={t("dash.chart.notEnough")}
                >
                  <TrendChart
                    rows={series.map((s) => ({
                      week: s.week,
                      satisfaction: s.satisfaction,
                    }))}
                    series={[
                      {
                        key: "satisfaction",
                        label: t("dash.series.satisfaction"),
                      },
                    ]}
                  />
                </ChartCard>
              </div>

              {keys.length > 0 && (
                <Card>
                  <h2 className="mb-2 font-semibold">{t("an.trends")}</h2>

                  <div className="mb-3 flex flex-wrap gap-2">
                    {keys.map((k) => (
                      <label
                        key={k}
                        dir="auto"
                        className="flex min-h-9 items-center gap-2 rounded-full border border-brand-100 px-3 py-1.5 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={active.includes(k)}
                          onChange={(e) =>
                            setPicked(
                              e.target.checked
                                ? [...active, k]
                                : active.filter((x) => x !== k)
                            )
                          }
                        />
                        {labels.get(k)}
                      </label>
                    ))}
                  </div>

                  <TrendChart
                    rows={trendRows}
                    series={active.map((k) => ({
                      key: k,
                      label: labels.get(k) ?? k,
                    }))}
                    height={300}
                  />
                </Card>
              )}

              {distMetric && (
                <ChartCard
                  title={t("an.howRated")}
                  description={t("an.howRatedDesc", {
                    week: latest!.weekId,
                  })}
                  actions={
                    <Select
                      value={distMetric.metricKey}
                      onChange={(e) => setDistKey(e.target.value)}
                      aria-label={t("an.metricAria")}
                      className="max-w-xs"
                    >
                      {cards.map((c) => (
                        <option key={c.metricKey} value={c.metricKey}>
                          {c.label}
                        </option>
                      ))}
                    </Select>
                  }
                >
                  <SimpleBarChart
                    rows={dist.map((r) => ({
                      name: t("an.ratingRow", {
                        r: r.rating,
                        p: r.percent,
                      }),
                      value: r.count,
                    }))}
                    label={t("an.responsesLabel")}
                    color="#7c3aed"
                  />
                </ChartCard>
              )}

              <section>
                <h2 className="mb-2 font-semibold">{t("an.weekly")}</h2>

                <DataTable
                  rows={pager.items}
                  rowKey={(a) => a.id}
                  columns={[
                    {
                      header: t("an.col.week"),
                      cell: (a) => a.weekId,
                    },
                    {
                      header: t("an.col.responses"),
                      cell: (a) => `${a.responseCount} / ${a.eligibleMembers}`,
                    },
                    {
                      header: t("an.col.participation"),
                      cell: (a) => formatPercent(a.responseRate),
                    },
                    {
                      header: t("an.col.satisfaction"),
                      cell: (a) =>
                        a.belowThreshold ? (
                          <Badge>{t("an.below")}</Badge>
                        ) : (
                          formatScore(a.overallSatisfaction)
                        ),
                    },
                  ]}
                />

                <Pagination
                  page={pager.page}
                  pageCount={pager.pageCount}
                  onChange={pager.setPage}
                  label={t("an.pages")}
                />
              </section>

              <p className="text-xs text-slate-500">{t("an.footnote")}</p>
            </div>
          );
        })()
      )}
    </AsyncView>
  );
}

export default function Page() {
  const { t } = useI18n();

  return (
    <>
      <PageHeader
        title={t("nav.analytics")}
        description={t("an.desc")}
      />
      <ClubGate>{(club) => <Analytics club={club} />}</ClubGate>
    </>
  );
}