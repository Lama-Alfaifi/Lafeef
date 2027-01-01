"use client";

import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { StatCard, StatGrid } from "@/components/ui/Card";
import { SectionHeading } from "@/components/ui/Section";
import { DataTable } from "@/components/ui/DataTable";
import { useAsync } from "@/hooks/useAsync";
import { latestPerClub } from "@/lib/analytics/university";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { listClubs } from "@/services/clubs";
import { listAllAnalytics, listAllInsights, listAllRecommendations } from "@/services/insights";
import { formatPercent, formatScore } from "@/utils/format";
import { analyticsFreshness } from "@/utils/dates";
import { ExportUniversityButton } from "@/components/features/ExportUniversityButton";
import { ClubIdentityMark, CountTicks, DocumentMark, EvidenceTicks, ScoreScale } from "@/components/features/VisualIndex";

export default function AdminReportsPage() {
  const { t } = useI18n();
  const { data, loading, error, reload } = useAsync(async () => {
    const [clubs, analytics, insights, recs] = await Promise.all([listClubs(), listAllAnalytics(), listAllInsights(), listAllRecommendations()]);
    return { clubs, analytics, insights, recs };
  }, []);

  return (
    <>
      <PageHeader title={t("ar.title")} description={t("ar.desc")} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {data && (() => {
          const { clubs, analytics, insights, recs } = data;
          const label = new Map<string, string>();
          analytics.forEach((a) => a.metrics.forEach((m) => label.set(m.metricKey, m.label)));
          const areas = new Map<string, Set<string>>();
          insights.filter((i) => i.kind === "area_for_improvement").forEach((i) => {
            const key = i.supportingMetrics[0]?.metricKey ?? `theme:${i.title}`;
            areas.set(key, (areas.get(key) ?? new Set()).add(i.clubId));
          });
          const common = [...areas.entries()].map(([key, set]) => ({ key, name: label.get(key) ?? key.replace("theme:", ""), clubs: set.size })).sort((a, b) => b.clubs - a.clubs).slice(0, 8);
          const latest = latestPerClub(analytics);
          const ranked = clubs.filter((c) => latest.has(c.id)).map((c) => ({ c, a: latest.get(c.id)! })).sort((x, y) => (y.a.overallSatisfaction ?? 0) - (x.a.overallSatisfaction ?? 0));
          const done = recs.filter((r) => r.status === "completed").length;
          const actioned = recs.filter((r) => r.status !== "not_started").length;
          return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-y-2 border-ink-900 py-4">
                <DocumentMark />
                <ExportUniversityButton clubs={clubs} analytics={analytics} insights={insights} recs={recs} />
              </div>
              <StatGrid>
                <StatCard label={t("ar.stat.issued")} value={recs.length} visual={<CountTicks value={recs.length} label={`${t("ar.stat.issued")} ${recs.length}`} />} />
                <StatCard label={t("ar.stat.acted")} value={recs.length ? formatPercent(actioned / recs.length) : "—"} visual={<EvidenceTicks ratio={recs.length ? actioned / recs.length : null} label={t("ar.stat.acted")} />} />
                <StatCard label={t("ar.stat.completed")} value={recs.length ? formatPercent(done / recs.length) : "—"} visual={<EvidenceTicks ratio={recs.length ? done / recs.length : null} label={t("ar.stat.completed")} />} />
              </StatGrid>
              <section>
                <SectionHeading title={t("ar.common")} />
                <DataTable rows={common} rowKey={(r) => r.key} caption={t("ar.common")} emptyTitle={t("ar.common.empty")} columns={[{ header: t("ar.col.area"), cell: (r) => <span dir="auto" className="break-words">{r.name}</span> }, { header: t("ar.col.affected"), cell: (r) => <span className="flex items-center gap-2"><span className="tabular-nums">{r.clubs}</span><CountTicks value={r.clubs} label={`${r.name} ${r.clubs}`} /></span> }]} />
              </section>
              <section>
                <SectionHeading title={t("ar.ranked")} />
                <DataTable rows={ranked} rowKey={(r) => r.c.id} caption={t("ar.ranked")} emptyTitle={t("ar.ranked.empty")} columns={[
                  { header: t("ar.col.club"), cell: (r) => <span className="flex items-center gap-2.5"><ClubIdentityMark name={r.c.name} logoUrl={r.c.logoUrl} size="sm" /><span dir="auto" className="break-words font-medium">{r.c.name}</span></span> },
                  { header: t("ar.col.satisfaction"), cell: (r) => <span className="flex flex-wrap items-center gap-3"><span className="tabular-nums">{formatScore(r.a.overallSatisfaction)}</span><ScoreScale value={r.a.overallSatisfaction} label={`${r.c.name} ${formatScore(r.a.overallSatisfaction)}`} className="w-28" /></span> },
                  { header: t("ar.col.participation"), cell: (r) => <span className="flex flex-wrap items-center gap-3"><span className="tabular-nums">{formatPercent(r.a.responseRate)}</span><EvidenceTicks ratio={r.a.responseRate} label={`${r.c.name} ${formatPercent(r.a.responseRate)}`} /></span> },
                  { header: t("ar.col.week"), cell: (r) => analyticsFreshness(r.a.weekId).stale
                    ? <Badge tone="yellow">{t("analytics.staleWeek", { week: r.a.weekId })}</Badge>
                    : <span dir="ltr" className="tabular-nums">{r.a.weekId}</span> },
                ]} />
              </section>
            </div>
          );
        })()}
      </AsyncView>
    </>
  );
}