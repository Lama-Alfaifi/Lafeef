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
import { StatCard, StatGrid } from "@/components/ui/Card";
import { SectionCard, SectionHeading } from "@/components/ui/Section";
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
import { analyticsFreshness } from "@/utils/dates";
import { sanitizeAnalytics } from "@/lib/privacy/policy";
import {
  extremes,
  metricCards,
  ratingDistribution,
  weeklySeries,
} from "@/utils/metricView";
import { ExportReportButton } from "@/components/features/ExportReportButton";
import type { Club } from "@/types";
import { CHART_COLORS } from "@/utils/accent";
import { EvidenceTicks, ScoreScale } from "@/components/features/VisualIndex";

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
          const satisfactionTrend = latest?.trends["overall_satisfaction"];
          const satisfactionDelta = satisfactionTrend?.change;
          const stale = analyticsFreshness(latestAny.weekId).stale;
          const choiceResults = latest ? sanitizeAnalytics(latest).choiceResults ?? [] : [];

          return (
            <div className="space-y-10">
              {stale && (
                <Alert tone="warning" title={t("an.stale", { week: latestAny.weekId })} />
              )}
              <div className="flex justify-end">
                <ExportReportButton
                  clubId={club.id}
                  clubName={club.name}
                  analytics={data}
                  attendance={att}
                />
              </div>
              {latestAny.belowThreshold && (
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
              )}
              {ready.length === 0 && (
                <EmptyState variant="below-threshold" title={t("privacy.below.title")} description={t("privacy.below.desc")} />
              )}

              <StatGrid>
                <StatCard
                  label={t("an.stat.participation")}
                  value={formatPercent(latestAny.responseRate)}
                  hint={`${t("dash.hint.members", {
                    a: latestAny.responseCount,
                    b: latestAny.eligibleMembers,
                  })} · ${latestAny.weekId}`}
                  visual={<EvidenceTicks ratio={latestAny.responseRate} label={`${t("an.stat.participation")} ${formatPercent(latestAny.responseRate)}`} />}
                />

                <StatCard
                  label={t("an.stat.overall")}
                  value={formatScore(latest?.overallSatisfaction)}
                  hint={
                    satisfactionDelta === undefined
                      ? latest?.weekId
                      : `${t("dash.hint.delta", {
                          delta: `${
                            satisfactionDelta >= 0 ? "+" : ""
                          }${satisfactionDelta.toFixed(1)}`,
                        })}${satisfactionTrend ? ` · ${t("ins.vsWeek", { week: satisfactionTrend.previousWeekId })}` : ""} · ${latest?.weekId}`
                  }
                  visual={<ScoreScale value={latest?.overallSatisfaction} label={`${t("an.stat.overall")} ${formatScore(latest?.overallSatisfaction)}`} />}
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
              </StatGrid>

              {att && att.rate !== null && (
                <StatGrid>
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
                </StatGrid>
              )}

              {cards.length > 0 && (
                <section>
                  <SectionHeading title={t("an.metrics", { week: latest!.weekId })} />

                  <div className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
                    {cards.map((c) => (
                      <MetricCard key={c.metricKey} card={c} />
                    ))}
                  </div>
                </section>
              )}

              {choiceResults.length > 0 && latest && (
                <section>
                  <SectionHeading title={t("an.choices", { week: latest.weekId })} />
                  <div className="grid gap-x-10 gap-y-10 lg:grid-cols-2">
                    {choiceResults.map((c) => (
                      <ChartCard key={c.questionId} title={c.label}>
                        <SimpleBarChart
                          rows={c.options.map((o) => ({
                            name: `${o.option ?? t("an.choiceSuppressed")} (${o.percent}%)`,
                            value: o.count,
                          }))}
                          label={t("an.responsesLabel")}
                          color={CHART_COLORS[1]}
                        />
                      </ChartCard>
                    ))}
                  </div>
                </section>
              )}

              <div className="grid gap-x-10 gap-y-10 lg:grid-cols-2">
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
                        color: CHART_COLORS[1],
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
                <SectionCard title={t("an.trends")}>
                  <fieldset className="mb-3">
                    <legend className="sr-only">{t("an.trends")}</legend>
                    <div className="flex flex-wrap gap-2">
                    {keys.map((k) => (
                      <label
                        key={k}
                        dir="auto"
                        className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-800 has-[:checked]:border-pine-300 has-[:checked]:bg-pine-50"
                      >
                        <input
                          type="checkbox"
                          className="h-5 w-5 shrink-0 accent-pine-700"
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
                  </fieldset>

                  <TrendChart
                    rows={trendRows}
                    series={active.map((k) => ({
                      key: k,
                      label: labels.get(k) ?? k,
                    }))}
                    height={300}
                  />
                </SectionCard>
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
                    color={CHART_COLORS[5]}
                  />
                </ChartCard>
              )}

              <section>
                <SectionHeading title={t("an.weekly")} />
                <DataTable
                  caption={t("an.weekly")}
                  rows={pager.items}
                  rowKey={(a) => a.id}
                  columns={[
                    {
                      header: t("an.col.week"),
                      cell: (a) => <span dir="ltr" className="font-medium tabular-nums">{a.weekId}</span>,
                    },
                    {
                      header: t("an.col.responses"),
                      cell: (a) => <span dir="ltr" className="tabular-nums">{a.responseCount} / {a.eligibleMembers}</span>,
                    },
                    {
                      header: t("an.col.participation"),
                      cell: (a) => <span className="flex flex-wrap items-center gap-3"><span className="tabular-nums">{formatPercent(a.responseRate)}</span><EvidenceTicks ratio={a.responseRate} label={`${a.weekId} ${formatPercent(a.responseRate)}`} /></span>,
                    },
                    {
                      header: t("an.col.satisfaction"),
                      cell: (a) =>
                        a.belowThreshold ? (
                          <Badge tone="yellow">{t("an.below")}</Badge>
                        ) : (
                          <span className="flex flex-wrap items-center gap-3"><span className="tabular-nums">{formatScore(a.overallSatisfaction)}</span><ScoreScale value={a.overallSatisfaction} label={`${a.weekId} ${formatScore(a.overallSatisfaction)}`} className="w-28" /></span>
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

              <p className="text-xs leading-relaxed text-muted">{t("an.footnote")}</p>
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