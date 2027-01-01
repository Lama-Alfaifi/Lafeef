"use client";

import { truncateLabel } from "@/utils/chart";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface BarRow { name: string; value: number }

/** Horizontal bars (long labels stay readable on phones). Values come from stored data only. */
export function SimpleBarChart({
  rows, label, height = 260, color = "#2f3e50", domain, allowDecimals = false,
}: { rows: BarRow[]; label: string; height?: number; color?: string; domain?: [number, number]; allowDecimals?: boolean }) {
  return (
    <>
    <div style={{ height: Math.max(height, rows.length * 36 + 40) }} role="img" aria-label={label} dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#d6d9d4" horizontal={false} />
          <XAxis type="number" domain={domain} allowDecimals={allowDecimals} tick={{ fontSize: 12 }} />
          <YAxis type="category" dataKey="name" width={104} tick={{ fontSize: 12 }} tickFormatter={(v: string) => truncateLabel(v, 16)} />
          <Tooltip cursor={{ fill: "#eceeea" }} contentStyle={{ borderRadius: 4, border: "1px solid #d6d9d4", background: "#ffffff", boxShadow: "0 8px 24px -12px rgba(31,35,40,.35)" }} />
          <Bar dataKey="value" name={label} fill={color} radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
    <table className="sr-only [max-width:1px] [table-layout:fixed]">
      <caption>{label}</caption>
      <tbody>{rows.map((r) => <tr key={r.name}><th scope="row">{r.name}</th><td>{r.value}</td></tr>)}</tbody>
    </table>
    </>
  );
}