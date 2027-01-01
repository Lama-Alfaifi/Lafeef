import type { MessageKey } from "@/lib/i18n/core";
import { formatDate, formatPercent, formatScore } from "@/utils/format";
import {
  effectivePrivacyThreshold, isAggregateVisible, suppressChoiceOptions,
} from "@/lib/privacy/policy";
import { analyticsFreshness, weekGap } from "@/utils/dates";
import type { ChoiceResult } from "@/types";

export type Translate = (key: MessageKey) => string;
export type CellValue = string | number | null;

export interface ReportColumn {
  header: string;
  width: number;
  format?: "percent" | "score" | "signed";
  wrap?: boolean;
}
export interface ReportSheet {
  name: string;
  columns: ReportColumn[];
  rows: CellValue[][];
}

/** Minimal shapes: the report only needs these fields, so tests can build fixtures easily. */
export interface AnalyticsLike {
  weekId: string;
  responseCount: number;
  eligibleMembers: number;
  responseRate: number;
  overallSatisfaction?: number | null;
  belowThreshold: boolean;
  metrics: { metricKey: string; label: string; average: number; responseCount?: number }[];
  choiceResults?: ChoiceResult[];
  privacyThreshold?: number;
  computedAt?: number;
  trends: Record<string, {
    change: number; direction: "improving" | "declining" | "stable";
    previousWeekId?: string; gapWeeks?: number;
  } | undefined>;
}
export interface InsightLike { weekId: string; kind: string; title: string; description: string }
export interface RecommendationLike {
  createdAt: number;
  status: string;
  problem: string;
  evidence: string;
  recommendation: string;
  expectedGoal: string;
  baselineValue?: number | null;
  targetValue?: number | null;
  measurementWeekId?: string;
  measurementDeadlineWeekId?: string;
  measuredValue?: number;
  measuredWeekId?: string;
}
export interface AttendanceLike { rate: number | null; attended: number; rsvps: number }

export interface ClubReportInput {
  clubName: string;
  analytics: readonly AnalyticsLike[];
  insights: readonly InsightLike[];
  recs: readonly RecommendationLike[];
  attendance?: AttendanceLike | null;
  now?: number;
}

const TREND_KEY: Record<"improving" | "declining" | "stable", MessageKey> = {
  improving: "status.improving",
  declining: "status.declining",
  stable: "status.stable",
};
const REC_STATUS_KEY: Record<string, MessageKey> = {
  not_started: "rec.status.not_started",
  in_progress: "rec.status.in_progress",
  completed: "rec.status.completed",
  dismissed: "rec.status.dismissed",
};

/** Excel sheet names: max 31 characters, none of \ / ? * [ ] : */
export function safeSheetName(name: string): string {
  return name.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Sheet";
}

/**
 * The club president's export. Aggregated numbers only: weeks below the privacy minimum show no scores
 * and contribute no metric rows, and individual answers are never part of this data.
 */
export function sanitizeLike<T extends AnalyticsLike>(a: T): T {
  const threshold = effectivePrivacyThreshold(a.privacyThreshold);
  const metrics = a.belowThreshold ? [] : a.metrics.filter((m) => m.responseCount !== undefined && isAggregateVisible(m.responseCount, threshold));
  const keys = new Set(metrics.map((m) => m.metricKey));
  // Legacy trends without a known comparison week are not exported.
  const trends = Object.fromEntries(Object.entries(a.trends).filter(([k, tr]) =>
    keys.has(k) && tr?.previousWeekId !== undefined
    && weekGap(tr.previousWeekId, a.weekId) === tr.gapWeeks));
  const choiceResults = a.belowThreshold ? [] : (a.choiceResults ?? []).flatMap((c) => {
    const options = suppressChoiceOptions(c.options, c.responseCount, threshold);
    return options ? [{ ...c, options }] : [];
  });
  const weight = metrics.reduce((sum, m) => sum + (m.responseCount ?? 0), 0);
  const overall = metrics.find((m) => m.metricKey === "overall_satisfaction")?.average
    ?? (weight ? Math.round((metrics.reduce((sum, m) => sum + m.average * (m.responseCount ?? 0), 0) / weight) * 100) / 100 : null);
  return {
    ...a, metrics, choiceResults, trends, overallSatisfaction: overall,
    belowThreshold: metrics.length === 0 && choiceResults.length === 0,
    privacyThreshold: threshold,
  };
}

/** Choice-result rows shared by club and university exports. */
export function choiceRows(
  analytics: readonly AnalyticsLike[],
  t: Translate,
  clubName?: string,
): CellValue[][] {
  return analytics.flatMap((a) =>
    (a.choiceResults ?? []).flatMap((c) =>
      c.options.map((o): CellValue[] => [
        ...(clubName !== undefined ? [clubName] : []),
        a.weekId, c.label, o.option ?? t("xl.c.suppressed"), o.count, o.percent / 100,
      ]),
    ),
  );
}

export function buildClubReport(input: ClubReportInput, t: Translate): ReportSheet[] {
  const { clubName, insights, recs, attendance } = input;
  const analytics = input.analytics.map(sanitizeLike);
  const ready = analytics.filter((a) => !a.belowThreshold);
  const latestAny = analytics.at(-1);
  const latest = ready.at(-1);

  const freshness = latestAny
    ? analyticsFreshness(latestAny.weekId, new Date(input.now ?? Date.now()))
    : null;
  const summaryRows: CellValue[][] = [
    [t("xl.s.club"), clubName],
    [t("xl.s.generated"), formatDate(input.now ?? Date.now())],
    [t("xl.s.computedWeek"), latestAny?.weekId ?? "—"],
    ...(latestAny?.computedAt ? [[t("xl.s.computedAt"), formatDate(latestAny.computedAt)] as CellValue[]] : []),
    ...(freshness?.stale ? [[t("xl.s.stale"), latestAny!.weekId] as CellValue[]] : []),
    [t("an.stat.participation"), latestAny && !latestAny.belowThreshold ? formatPercent(latestAny.responseRate) : "—"],
    [t("an.stat.overall"), latest ? formatScore(latest.overallSatisfaction) : "—"],
  ];
  if (attendance && attendance.rate !== null) {
    summaryRows.push([t("an.stat.attendance"), `${formatPercent(attendance.rate)} (${attendance.attended}/${attendance.rsvps})`]);
  }
  summaryRows.push([t("xl.s.note"), ""]);

  return [
    {
      name: safeSheetName(t("xl.sheet.summary")),
      columns: [{ header: t("xl.c.item"), width: 28 }, { header: t("xl.c.value"), width: 44, wrap: true }],
      rows: summaryRows,
    },
    {
      name: safeSheetName(t("xl.sheet.weekly")),
      columns: [
        { header: t("an.col.week"), width: 14 },
        { header: t("an.col.responses"), width: 12 },
        { header: t("xl.c.eligible"), width: 18 },
        { header: t("an.col.participation"), width: 16, format: "percent" },
        { header: t("an.col.satisfaction"), width: 16, format: "score" },
      ],
      rows: analytics.map((a) => a.belowThreshold
        ? [a.weekId, t("xl.hidden"), t("xl.hidden"), t("xl.hidden"), t("xl.hidden")]
        : [a.weekId, a.responseCount, a.eligibleMembers, a.responseRate, a.overallSatisfaction ?? null]),
    },
    {
      name: safeSheetName(t("xl.sheet.metrics")),
      columns: [
        { header: t("an.col.week"), width: 14 },
        { header: t("xl.c.metric"), width: 40, wrap: true },
        { header: t("xl.c.average"), width: 12, format: "score" },
        { header: t("xl.c.change"), width: 24, format: "signed" },
        { header: t("xl.c.trend"), width: 14 },
        { header: t("xl.c.comparisonWeek"), width: 16 },
        { header: t("xl.c.gapWeeks"), width: 12 },
      ],
      rows: ready.flatMap((a) =>
        a.metrics.map((m): CellValue[] => {
          const tr = a.trends[m.metricKey];
          return [
            a.weekId, m.label, m.average, tr?.change ?? null,
            tr ? t(TREND_KEY[tr.direction]) : t("ins.new"),
            tr?.previousWeekId ?? null, tr?.gapWeeks ?? null,
          ];
        }),
      ),
    },
    {
      name: safeSheetName(t("xl.sheet.choices")),
      columns: [
        { header: t("an.col.week"), width: 14 },
        { header: t("xl.c.question"), width: 40, wrap: true },
        { header: t("xl.c.option"), width: 36, wrap: true },
        { header: t("xl.c.count"), width: 12 },
        { header: t("xl.c.percent"), width: 12, format: "percent" },
      ],
      rows: choiceRows(ready, t),
    },
    {
      name: safeSheetName(t("xl.sheet.insights")),
      columns: [
        { header: t("an.col.week"), width: 14 },
        { header: t("xl.c.type"), width: 20 },
        { header: t("xl.c.title"), width: 36, wrap: true },
        { header: t("xl.c.description"), width: 70, wrap: true },
      ],
      rows: insights.map((i) => [i.weekId, i.kind === "strength" ? t("xl.kind.strength") : t("xl.kind.area"), i.title, i.description]),
    },
    {
      name: safeSheetName(t("xl.sheet.recs")),
      columns: [
        { header: t("xl.c.created"), width: 16 },
        { header: t("xl.c.status"), width: 16 },
        { header: t("rec.f.problem"), width: 40, wrap: true },
        { header: t("rec.f.evidence"), width: 40, wrap: true },
        { header: t("rec.f.recommendation"), width: 50, wrap: true },
        { header: t("rec.f.goal"), width: 36, wrap: true },
        { header: t("xl.c.baseline"), width: 12, format: "score" },
        { header: t("xl.c.target"), width: 12, format: "score" },
        { header: t("xl.c.measurementWeek"), width: 16 },
        { header: t("xl.c.deadlineWeek"), width: 16 },
        { header: t("xl.c.measuredValue"), width: 14, format: "score" },
        { header: t("xl.c.measuredWeek"), width: 16 },
      ],
      rows: recs.map((r) => [
        formatDate(r.createdAt),
        REC_STATUS_KEY[r.status] ? t(REC_STATUS_KEY[r.status]!) : r.status,
        r.problem,
        r.evidence,
        r.recommendation,
        r.expectedGoal,
        r.baselineValue ?? null,
        r.targetValue ?? null,
        r.measurementWeekId ?? null,
        r.measurementDeadlineWeekId ?? null,
        r.measuredValue ?? null,
        r.measuredWeekId ?? null,
      ]),
    },
  ];
}