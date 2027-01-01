"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { shortWeek } from "@/utils/chart";
import { CHART_COLORS } from "@/utils/accent";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface TrendSeries { key: string; label: string; color?: string }
const COLORS = CHART_COLORS;

/** rows: [{ week: "2026-W40", <seriesKey>: number | null }] — values come from stored analytics only. Charts stay left-to-right in both languages. */
export function TrendChart({ rows, series, height = 260, max = 5 }: { rows: Record<string, string | number | null>[]; series: TrendSeries[]; height?: number; max?: number }) {
  const { t } = useI18n();
  return (
    <>
    <div style={{ height }} role="img" aria-label={t("chart.trend")} dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#ded3be" />
          <XAxis dataKey="week" tick={{ fontSize: 12 }} tickFormatter={shortWeek} interval="preserveStartEnd" minTickGap={12} />
          <YAxis domain={[0, max]} tick={{ fontSize: 12 }} />
          <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #ded3be", background: "#fffdf8", boxShadow: "0 12px 30px -12px rgba(12,46,43,.4)" }} />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
          {series.map((s, i) => (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color ?? COLORS[i % COLORS.length]} strokeWidth={3} dot={{ r: 4, strokeWidth: 2, fill: "#fff" }} activeDot={{ r: 6 }} connectNulls />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
    <table className="sr-only">
      <caption>{t("ui.chartData")}</caption>
      <thead><tr><th scope="col">week</th>{series.map((x) => <th key={x.key} scope="col">{x.label}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}><th scope="row">{String(r.week ?? "")}</th>{series.map((x) => <td key={x.key}>{r[x.key] ?? "—"}</td>)}</tr>
        ))}
      </tbody>
    </table>
    </>
  );
}