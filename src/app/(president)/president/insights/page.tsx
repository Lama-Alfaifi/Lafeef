"use client";

import { useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { ClubGate } from "@/components/features/ClubGate";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { FilterBar } from "@/components/ui/FilterBar";
import { SectionCard, SectionHeading } from "@/components/ui/Section";
import { Select } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/States";
import { useAsync } from "@/hooks/useAsync";
import type { MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { listClubAnalytics, listClubInsights } from "@/services/insights";
import type { Insight, WeeklyAnalytics } from "@/types";
import { formatDate, formatScore } from "@/utils/format";
import { analyticsFreshness } from "@/utils/dates";

const EVIDENCE: Record<string, MessageKey> = {
  low_score: "ins.ev.low_score",
  declining_trend: "ins.ev.declining_trend",
  repeated_feedback: "ins.ev.repeated_feedback",
};

function InsightCard({ i, analytics, tone }: { i: Insight; analytics: WeeklyAnalytics; tone: "green" | "yellow" }) {
  const { t } = useI18n();
  const ev = i.evidenceType ? EVIDENCE[i.evidenceType] : undefined;
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <p dir="auto" className="min-w-0 break-words font-semibold text-ink-900">{i.title}</p>
        {ev && <Badge tone={tone}>{t(ev)}</Badge>}
      </div>
      <p dir="auto" className="mt-1 break-words text-sm leading-relaxed text-ink-800">{i.description}</p>
      {i.supportingMetrics.map((s) => (
        <p key={s.metricKey} className="mt-2 text-xs text-muted">
          {t("ins.supporting")} <span dir="auto">{analytics.metrics.find((m) => m.metricKey === s.metricKey)?.label ?? s.metricKey}</span> = <strong className="tabular-nums text-ink-900">{formatScore(s.value)}</strong>
        </p>
      ))}
    </Card>
  );
}

function Insights({ clubId }: { clubId: string }) {
  const { t, locale } = useI18n();
  const { data, loading, error, reload } = useAsync(async () => {
    const [analytics, insights] = await Promise.all([listClubAnalytics(clubId), listClubInsights(clubId)]);
    return { analytics: analytics.filter((a) => !a.belowThreshold).reverse(), total: analytics.length, insights };
  }, [clubId]);
  const [week, setWeek] = useState("");

  return (
    <AsyncView loading={loading} error={error} onRetry={reload}>
      {!data || data.analytics.length === 0 ? (
        data && data.total > 0 ? (
          <EmptyState variant="below-threshold" title={t("privacy.below.title")} description={t("privacy.below.desc")} />
        ) : (
          <EmptyState title={t("ins.empty.title")} description={t("ins.empty.desc")} />
        )
      ) : (() => {
        const a = data.analytics.find((x) => x.weekId === week) ?? data.analytics[0]!;
        const items = data.insights.filter((i) => i.weekId === a.weekId);
        const strengths = items.filter((i) => i.kind === "strength");
        const areas = items.filter((i) => i.kind === "area_for_improvement");
        return (
          <div className="space-y-6">
            <FilterBar label={t("ui.filters")}>
              <Select className="max-w-xs" value={a.weekId} onChange={(e) => setWeek(e.target.value)} aria-label={t("ins.weekAria")}>
                {data.analytics.map((x) => <option key={x.weekId} value={x.weekId}>{x.weekId}</option>)}
              </Select>
              <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span>{t("analytics.computedWeek", { week: a.weekId })} · {formatDate(a.computedAt)}</span>
                {analyticsFreshness(a.weekId).stale && <Badge tone="yellow">{t("analytics.staleWeek", { week: a.weekId })}</Badge>}
              </span>
            </FilterBar>

            {a.report ? (
              <SectionCard title={t("ins.exec")}>
                <p dir="auto" className="max-w-reading break-words text-sm leading-relaxed text-ink-800">{a.report.executiveSummary}</p>
              </SectionCard>
            ) : (
              <Alert tone="warning" title={t("ins.noAi")} />
            )}

            <section>
              <SectionHeading title={t("ins.strengths")} />
              {strengths.length === 0 ? <EmptyState title={t("ins.noStrengths")} /> : <div className="grid gap-3 md:grid-cols-2">{strengths.map((i) => <InsightCard key={i.id} i={i} analytics={a} tone="green" />)}</div>}
            </section>
            <section>
              <SectionHeading title={t("ins.areas")} />
              {areas.length === 0 ? <EmptyState title={t("ins.noAreas")} /> : <div className="grid gap-3 md:grid-cols-2">{areas.map((i) => <InsightCard key={i.id} i={i} analytics={a} tone="yellow" />)}</div>}
            </section>
            {a.report && a.report.themes.length > 0 && (
              <SectionCard title={t("ins.themes")}>
                <ul className="flex flex-wrap gap-2">
                  {a.report.themes.map((th) => <li key={th.theme}><Badge tone={th.sentiment === "positive" ? "green" : th.sentiment === "negative" ? "red" : "gray"}><span dir="auto">{th.theme}</span> · {pluralize(locale, th.mentions, PLURALS.mentions)}</Badge></li>)}
                </ul>
              </SectionCard>
            )}
            {(a.choiceResults ?? []).length > 0 && (
              <SectionCard title={t("an.choices", { week: a.weekId })}>
                <ul className="divide-y divide-line text-sm">
                  {(a.choiceResults ?? []).map((c) => (
                    <li key={c.questionId} className="py-3 first:pt-0 last:pb-0">
                      <p dir="auto" className="break-words font-medium text-ink-900">{c.label}</p>
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {c.options.map((o, idx) => (
                          <li key={idx}>
                            <Badge tone={o.option === null ? "yellow" : "gray"}>
                              <span dir="auto">{o.option ?? t("an.choiceSuppressed")}</span>
                              <span dir="ltr" className="tabular-nums">{o.percent}%</span>
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </SectionCard>
            )}
            <p className="text-xs leading-relaxed text-muted">{t("ins.footnote")}</p>
            <SectionCard title={t("ins.trends")}>
                <ul className="divide-y divide-line text-sm">
                  {a.metrics.map((m) => {
                    const tr = a.trends[m.metricKey];
                    return (
                      <li key={m.metricKey} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <span dir="auto" className="min-w-0 break-words font-medium text-ink-900">{m.label}</span>
                        <span className="flex flex-wrap items-center gap-2"><span className="font-bold tabular-nums">{formatScore(m.average)}</span>{tr ? <><span className="text-xs text-muted">{t("ins.vsWeek", { week: tr.previousWeekId })}</span><span dir="ltr" className="text-xs tabular-nums text-muted">{tr.change >= 0 ? "+" : ""}{tr.change.toFixed(2)}</span><StatusBadge status={tr.direction} /></> : <Badge>{t("ins.new")}</Badge>}</span>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-3 text-xs leading-relaxed text-muted">{t("ins.trendNote")}</p>
            </SectionCard>
          </div>
        );
      })()}
    </AsyncView>
  );
}

export default function Page() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader eyebrow={t("role.president")} title={t("ins.title")} description={t("ins.desc")} />
      <ClubGate>{(club) => <Insights clubId={club.id} />}</ClubGate>
    </>
  );
}