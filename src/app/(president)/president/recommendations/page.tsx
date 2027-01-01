"use client";

import { useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { ClubGate } from "@/components/features/ClubGate";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Card, StatCard, StatGrid } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/States";
import { TabPanel, Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { errorMessage } from "@/lib/api";
import type { MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { listClubAnalytics, listClubRecommendations, setRecommendationStatus } from "@/services/insights";
import type { Recommendation, RecommendationStatus, WeeklyAnalytics } from "@/types";
import { formatDate, formatScore } from "@/utils/format";
import {
  filterRecommendations, improvementFor, improvementLabel, improvementSummary, recommendationCounts, RECOMMENDATION_STATUSES,
  type RecommendationFilter,
} from "@/utils/recommendations";

const STATUS_KEY: Record<RecommendationStatus, MessageKey> = {
  not_started: "rec.status.not_started",
  in_progress: "rec.status.in_progress",
  completed: "rec.status.completed",
  dismissed: "rec.status.dismissed",
};

/** Before/after comparison using only stored numbers; wording never claims causation. */
function Improvement({ rec, analytics }: { rec: Recommendation; analytics: WeeklyAnalytics[] }) {
  const { t, locale } = useI18n();
  const i = improvementFor(rec, analytics);
  if (i.kind === "not_applicable") return null;
  if (i.kind === "waiting")
    return <p className="mt-3 text-xs text-muted">{t("rec.waiting", { score: formatScore(i.valueAtCompletion) })}</p>;
  if (i.kind === "expired")
    return <p className="mt-3 text-xs text-muted">{t("rec.expired", { week: i.deadlineWeekId, score: formatScore(i.baseline) })}</p>;
  return (
    <div className="mt-3 rounded-control border border-line bg-faint p-3 text-sm">
      <p className="font-semibold text-ink-900">{improvementLabel(i.direction, locale)}</p>
      <p className="mt-0.5 leading-relaxed text-ink-800">
        {t("rec.measured", { a: formatScore(i.baseline), b: formatScore(i.current), change: `${i.change >= 0 ? "+" : ""}${i.change.toFixed(2)}`, week: i.weekId })}
      </p>
    </div>
  );
}

function Recommendations({ clubId }: { clubId: string }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const { data, loading, error, reload } = useAsync(async () => {
    const [recs, analytics] = await Promise.all([listClubRecommendations(clubId), listClubAnalytics(clubId)]);
    return { recs, analytics };
  }, [clubId]);
  const [tab, setTab] = useState<RecommendationFilter>("open");
  const [busy, setBusy] = useState<string | null>(null);

  async function change(rec: Recommendation, status: RecommendationStatus) {
    setBusy(rec.id);
    try {
      await setRecommendationStatus(rec, status, data!.analytics);
      toast(t("rec.updated"), "success");
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <AsyncView loading={loading} error={error} onRetry={reload}>
      {!data || data.recs.length === 0 ? (
        <EmptyState title={t("rec.empty.title")} description={t("rec.empty.desc")} />
      ) : (() => {
        const counts = recommendationCounts(data.recs);
        const summary = improvementSummary(data.recs, data.analytics);
        const shown = filterRecommendations(data.recs, tab);
        return (
          <div className="space-y-6">
            <StatGrid>
              <StatCard label={t("rec.stat.open")} value={counts.open} hint={t("rec.stat.openHint", { a: counts.not_started, b: counts.in_progress })} />
              <StatCard label={t("rec.status.completed")} value={counts.completed} />
              <StatCard label={t("rec.stat.measured")} value={summary.measured} hint={summary.waiting ? t("rec.stat.measuredHint", { n: summary.waiting }) : undefined} />
              <StatCard label={t("rec.stat.increased")} value={summary.measured ? t("rec.stat.increasedVal", { a: summary.increased, b: summary.measured }) : "—"} hint={summary.measured ? t("rec.stat.corr") : t("rec.stat.nothing")} />
            </StatGrid>

            <div>
              <Tabs
                id="recs" label={t("rec.tabsLabel")} value={tab} onChange={(v) => setTab(v as RecommendationFilter)}
                items={[
                  { value: "open", label: t("rec.tab.open"), count: counts.open },
                  { value: "completed", label: t("rec.status.completed"), count: counts.completed },
                  { value: "dismissed", label: t("rec.status.dismissed"), count: counts.dismissed },
                  { value: "all", label: t("mc.tab.all"), count: counts.all },
                ]}
              />
              <TabPanel id="recs" value={tab} active={tab}>
                {shown.length === 0 ? <EmptyState title={t("notif.group.empty.title")} description={t("notif.group.empty.other")} /> : (
                  <div className="space-y-4">
                    {shown.map((r) => (
                      <Card key={r.id}>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={r.status} />
                            <span className="text-xs text-muted">{t("rec.created", { date: formatDate(r.createdAt) })}</span>
                            {r.baselineValue != null && <Badge>{t("rec.baseline", { score: formatScore(r.baselineValue) })}</Badge>}
                            {r.targetValue != null && <Badge>{t("rec.target", { score: formatScore(r.targetValue) })}</Badge>}
                            {r.measurementDeadlineWeekId && <Badge>{t("rec.deadline", { week: r.measurementDeadlineWeekId })}</Badge>}
                          </div>
                          <Select value={r.status} disabled={busy === r.id} onChange={(e) => change(r, e.target.value as RecommendationStatus)} className="min-h-11 w-full sm:w-auto" aria-label={t("rec.statusAria")}>
                            {RECOMMENDATION_STATUSES.map((s) => <option key={s.value} value={s.value}>{t(STATUS_KEY[s.value])}</option>)}
                          </Select>
                        </div>
                        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                          <div><dt className="text-eyebrow uppercase text-muted">{t("rec.f.problem")}</dt><dd dir="auto" className="mt-1 break-words leading-relaxed text-ink-800">{r.problem}</dd></div>
                          <div><dt className="text-eyebrow uppercase text-muted">{t("rec.f.evidence")}</dt><dd dir="auto" className="mt-1 break-words leading-relaxed text-ink-800">{r.evidence}</dd></div>
                          <div><dt className="text-eyebrow uppercase text-muted">{t("rec.f.recommendation")}</dt><dd dir="auto" className="mt-1 break-words leading-relaxed text-ink-800">{r.recommendation}</dd></div>
                          <div><dt className="text-eyebrow uppercase text-muted">{t("rec.f.goal")}</dt><dd dir="auto" className="mt-1 break-words leading-relaxed text-ink-800">{r.expectedGoal}</dd></div>
                        </dl>
                        <Improvement rec={r} analytics={data.analytics} />
                      </Card>
                    ))}
                  </div>
                )}
              </TabPanel>
            </div>
            <p className="text-xs leading-relaxed text-muted">{t("rec.footnote")}</p>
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
      <PageHeader eyebrow={t("role.president")} title={t("nav.recommendations")} description={t("rec.desc")} />
      <ClubGate>{(club) => <Recommendations clubId={club.id} />}</ClubGate>
    </>
  );
}