"use client";

import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, StatCard } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { useAsync } from "@/hooks/useAsync";
import { latestPerClub } from "@/lib/analytics/university";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { listClubs } from "@/services/clubs";
import { listAllAnalytics, listAllInsights, listAllRecommendations } from "@/services/insights";
import { formatPercent, formatScore } from "@/utils/format";
import { ExportUniversityButton } from "@/components/features/ExportUniversityButton";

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
              <div className="flex justify-end">
                <ExportUniversityButton clubs={clubs} analytics={analytics} insights={insights} recs={recs} />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <StatCard label={t("ar.stat.issued")} value={recs.length} />
                <StatCard label={t("ar.stat.acted")} value={recs.length ? formatPercent(actioned / recs.length) : "—"} />
                <StatCard label={t("ar.stat.completed")} value={recs.length ? formatPercent(done / recs.length) : "—"} />
              </div>
              <section>
                <h2 className="mb-2 font-semibold">{t("ar.common")}</h2>
                <DataTable rows={common} rowKey={(r) => r.key} emptyTitle={t("ar.common.empty")} columns={[{ header: t("ar.col.area"), cell: (r) => <span dir="auto">{r.name}</span> }, { header: t("ar.col.affected"), cell: (r) => r.clubs }]} />
              </section>
              <section>
                <h2 className="mb-2 font-semibold">{t("ar.ranked")}</h2>
                <Card className="p-0">
                  <DataTable rows={ranked} rowKey={(r) => r.c.id} emptyTitle={t("ar.ranked.empty")} columns={[
                    { header: t("ar.col.club"), cell: (r) => <span dir="auto">{r.c.name}</span> },
                    { header: t("ar.col.satisfaction"), cell: (r) => formatScore(r.a.overallSatisfaction) },
                    { header: t("ar.col.participation"), cell: (r) => formatPercent(r.a.responseRate) },
                    { header: t("ar.col.week"), cell: (r) => r.a.weekId },
                  ]} />
                </Card>
              </section>
            </div>
          );
        })()}
      </AsyncView>
    </>
  );
}