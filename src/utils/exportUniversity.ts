import type { MessageKey } from "@/lib/i18n/core";
import { formatDate, formatPercent, formatScore } from "@/utils/format";
import {
  choiceRows, safeSheetName, sanitizeLike,
  type AnalyticsLike, type ReportSheet, type Translate,
} from "@/utils/exportReport";
import { analyticsFreshness } from "@/utils/dates";

export interface UniAnalyticsLike extends AnalyticsLike { clubId: string }
export interface UniInsightLike { kind: string; title: string; clubId: string; supportingMetrics: { metricKey: string }[] }
export interface UniWeekLike { weekId: string; clubs: number; responses: number; avgResponseRate: number; avgSatisfaction?: number | null }
export interface UniClubLike { id: string; name: string; status: string }

export interface UniversityReportInput {
  clubs: readonly UniClubLike[];
  analytics: readonly UniAnalyticsLike[];
  latest: ReadonlyMap<string, UniAnalyticsLike>;
  weeks: readonly UniWeekLike[];
  insights: readonly UniInsightLike[];
  recs: readonly { status: string }[];
  now?: number;
}

const CLUB_STATUS_KEY: Record<string, MessageKey> = { active: "status.active", inactive: "status.inactive" };

/** Same rule as the Reports page: an area is counted once per club, keyed by its first supporting metric (or its title). */
export function commonAreas(analytics: readonly UniAnalyticsLike[], insights: readonly UniInsightLike[], limit = 8): { name: string; clubs: number }[] {
  const label = new Map<string, string>();
  analytics.forEach((a) => a.metrics.forEach((m) => label.set(m.metricKey, m.label)));
  const areas = new Map<string, Set<string>>();
  insights.filter((i) => i.kind === "area_for_improvement").forEach((i) => {
    const key = i.supportingMetrics[0]?.metricKey ?? `theme:${i.title}`;
    areas.set(key, (areas.get(key) ?? new Set()).add(i.clubId));
  });
  return [...areas.entries()]
    .map(([key, set]) => ({ name: label.get(key) ?? key.replace("theme:", ""), clubs: set.size }))
    .sort((a, b) => b.clubs - a.clubs)
    .slice(0, limit);
}

/** University-level export for administrators: aggregates only, scores hidden for clubs below the privacy minimum. */
export function buildUniversityReport(input: UniversityReportInput, t: Translate): ReportSheet[] {
  const { clubs, weeks, insights, recs } = input;
  const sanitize = sanitizeLike;
  const analytics = input.analytics.map(sanitize);
  const latest = new Map([...input.latest].map(([k, v]) => [k, sanitize(v)]));
  const actioned = recs.filter((r) => r.status !== "not_started").length;
  const done = recs.filter((r) => r.status === "completed").length;
  const pct = (n: number) => (recs.length ? formatPercent(n / recs.length) : "—");

  return [
    {
      name: safeSheetName(t("xl.sheet.summary")),
      columns: [{ header: t("xl.c.item"), width: 32 }, { header: t("xl.c.value"), width: 36, wrap: true }],
      rows: [
        [t("xl.s.generated"), formatDate(input.now ?? Date.now())],
        [t("adb.stat.clubs"), clubs.length],
        [t("xl.s.computedWeek"), weeks.at(-1)?.weekId ?? "—"],
        ...(weeks.at(-1) && analyticsFreshness(weeks.at(-1)!.weekId, new Date(input.now ?? Date.now())).stale
          ? [[t("xl.s.stale"), weeks.at(-1)!.weekId] as (string | number | null)[]]
          : []),
        ["" + t("ar.stat.issued"), recs.length],
        [t("ar.stat.acted"), pct(actioned)],
        [t("ar.stat.completed"), pct(done)],
        [t("xl.s.note"), ""],
      ],
    },
    {
      name: safeSheetName(t("xl.sheet.clubs")),
      columns: [
        { header: t("ar.col.club"), width: 34, wrap: true },
        { header: t("col.status"), width: 14 },
        { header: t("ar.col.week"), width: 14 },
        { header: t("ar.col.participation"), width: 16, format: "percent" },
        { header: t("ar.col.satisfaction"), width: 16, format: "score" },
      ],
      rows: clubs.map((c) => {
        const a = latest.get(c.id);
        return [
          c.name,
          CLUB_STATUS_KEY[c.status] ? t(CLUB_STATUS_KEY[c.status]!) : c.status,
          a?.weekId ?? null,
          a && !a.belowThreshold ? a.responseRate : null,
          a ? (a.belowThreshold ? t("xl.hidden") : (a.overallSatisfaction ?? null)) : null,
        ];
      }),
    },
    {
      name: safeSheetName(t("xl.sheet.weekly")),
      columns: [
        { header: t("aa.col.week"), width: 14 },
        { header: t("aa.col.clubs"), width: 18 },
        { header: t("aa.col.responses"), width: 12 },
        { header: t("aa.col.participation"), width: 16, format: "percent" },
        { header: t("aa.col.satisfaction"), width: 16, format: "score" },
      ],
      rows: weeks.map((w) => [w.weekId, w.clubs, w.responses, w.avgResponseRate, w.avgSatisfaction ?? null]),
    },
    {
      name: safeSheetName(t("xl.sheet.areas")),
      columns: [{ header: t("ar.col.area"), width: 48, wrap: true }, { header: t("ar.col.affected"), width: 18 }],
      rows: commonAreas(analytics, insights).map((a) => [a.name, a.clubs]),
    },
    {
      name: safeSheetName(t("xl.sheet.choices")),
      columns: [
        { header: t("ar.col.club"), width: 34, wrap: true },
        { header: t("an.col.week"), width: 14 },
        { header: t("xl.c.question"), width: 40, wrap: true },
        { header: t("xl.c.option"), width: 36, wrap: true },
        { header: t("xl.c.count"), width: 12 },
        { header: t("xl.c.percent"), width: 12, format: "percent" },
      ],
      rows: clubs.flatMap((c) =>
        choiceRows(analytics.filter((a) => a.clubId === c.id && !a.belowThreshold), t, c.name)),
    },
  ];
}

export { formatScore };