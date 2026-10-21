"use client";

import { useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { ClubGate } from "@/components/features/ClubGate";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/States";
import { useAsync } from "@/hooks/useAsync";
import type { MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { listClubAnalytics, listClubInsights } from "@/services/insights";
import type { Insight, WeeklyAnalytics } from "@/types";
import { formatScore } from "@/utils/format";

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
        <p dir="auto" className="font-medium">{i.title}</p>
        {ev && <Badge tone={tone}>{t(ev)}</Badge>}
      </div>
      <p dir="auto" className="mt-1 text-sm text-ink-700">{i.description}</p>
      {i.supportingMetrics.map((s) => (
        <p key={s.metricKey} className="mt-2 text-xs text-slate-500">
          {t("ins.supporting")} <span dir="auto">{analytics.metrics.find((m) => m.metricKey === s.metricKey)?.label ?? s.metricKey}</span> = <strong>{formatScore(s.value)}</strong>
        </p>
      ))}
    </Card>
  );
}

function Insights({ clubId }: { clubId: string }) {
  const { t, locale } = useI18n();
  const { data, loading, error, reload } = useAsync(async () => {
    const [analytics, insights] = await Promise.all([listClubAnalytics(clubId), listClubInsights(clubId)]);
    return { analytics: analytics.filter((a) => !a.belowThreshold).reverse(), insights };
  }, [clubId]);
  const [week, setWeek] = useState("");

  return (
    <AsyncView loading={loading} error={error} onRetry={reload}>
      {!data || data.analytics.length === 0 ? (
        <EmptyState title={t("ins.empty.title")} description={t("ins.empty.desc")} />
      ) : (() => {
        const a = data.analytics.find((x) => x.weekId === week) ?? data.analytics[0]!;
        const items = data.insights.filter((i) => i.weekId === a.weekId);
        const strengths = items.filter((i) => i.kind === "strength");
        const areas = items.filter((i) => i.kind === "area_for_improvement");
        return (
          <div className="space-y-6">
            <Select className="max-w-xs" value={a.weekId} onChange={(e) => setWeek(e.target.value)} aria-label={t("ins.weekAria")}>
              {data.analytics.map((x) => <option key={x.weekId} value={x.weekId}>{x.weekId}</option>)}
            </Select>

            {a.report ? (
              <Card><h2 className="font-semibold">{t("ins.exec")}</h2><p dir="auto" className="mt-1 text-sm text-ink-700">{a.report.executiveSummary}</p></Card>
            ) : (
              <Card className="border-sun-200 bg-sun-50 text-sm text-sun-700">{t("ins.noAi")}</Card>
            )}

            <section>
              <h2 className="mb-2 font-semibold">{t("ins.strengths")}</h2>
              {strengths.length === 0 ? <p className="text-sm text-slate-500">{t("ins.noStrengths")}</p> : <div className="grid gap-3 md:grid-cols-2">{strengths.map((i) => <InsightCard key={i.id} i={i} analytics={a} tone="green" />)}</div>}
            </section>
            <section>
              <h2 className="mb-2 font-semibold">{t("ins.areas")}</h2>
              {areas.length === 0 ? <p className="text-sm text-slate-500">{t("ins.noAreas")}</p> : <div className="grid gap-3 md:grid-cols-2">{areas.map((i) => <InsightCard key={i.id} i={i} analytics={a} tone="yellow" />)}</div>}
            </section>
            {a.report && a.report.themes.length > 0 && (
              <section>
                <h2 className="mb-2 font-semibold">{t("ins.themes")}</h2>
                <ul className="flex flex-wrap gap-2">
                  {a.report.themes.map((th) => <li key={th.theme}><Badge tone={th.sentiment === "positive" ? "green" : th.sentiment === "negative" ? "red" : "gray"}><span dir="auto">{th.theme}</span> · {pluralize(locale, th.mentions, PLURALS.mentions)}</Badge></li>)}
                </ul>
              </section>
            )}
            <p className="text-xs text-slate-500">{t("ins.footnote")}</p>
            <section>
              <h2 className="mb-2 font-semibold">{t("ins.trends")}</h2>
              <Card>
                <ul className="divide-y divide-brand-50 text-sm">
                  {a.metrics.map((m) => {
                    const tr = a.trends[m.metricKey];
                    return (
                      <li key={m.metricKey} className="flex items-center justify-between py-2">
                        <span dir="auto">{m.label}</span>
                        <span className="flex items-center gap-2">{formatScore(m.average)}{tr ? <><span dir="ltr" className="text-xs text-slate-400">{tr.change >= 0 ? "+" : ""}{tr.change.toFixed(2)}</span><StatusBadge status={tr.direction} /></> : <Badge>{t("ins.new")}</Badge>}</span>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-3 text-xs text-slate-400">{t("ins.trendNote")}</p>
              </Card>
            </section>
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
      <PageHeader title={t("ins.title")} description={t("ins.desc")} />
      <ClubGate>{(club) => <Insights clubId={club.id} />}</ClubGate>
    </>
  );
}