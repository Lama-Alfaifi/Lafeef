"use client";

import { truncateLabel } from "@/utils/chart";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface BarRow { name: string; value: number }

/** Horizontal bars (long labels stay readable on phones). Values come from stored data only. */
export function SimpleBarChart({
  rows, label, height = 260, color = "#7c6cf0", domain, allowDecimals = false,
}: { rows: BarRow[]; label: string; height?: number; color?: string; domain?: [number, number]; allowDecimals?: boolean }) {
  return (
    <div style={{ height: Math.max(height, rows.length * 36 + 40) }} role="img" aria-label={label} dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#ebe7f7" horizontal={false} />
          <XAxis type="number" domain={domain} allowDecimals={allowDecimals} tick={{ fontSize: 12 }} />
          <YAxis type="category" dataKey="name" width={104} tick={{ fontSize: 12 }} tickFormatter={(v: string) => truncateLabel(v, 16)} />
          <Tooltip cursor={{ fill: "#f3f1fe" }} contentStyle={{ borderRadius: 16, border: "2px solid #fff", boxShadow: "0 12px 30px -12px rgba(60,45,150,.35)" }} />
          <Bar dataKey="value" name={label} fill={color} radius={[0, 10, 10, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}