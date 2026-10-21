"use client";

import { useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { ChevronIcon } from "@/components/ui/Icon";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { cn } from "@/utils/format";
import { dayKey, groupByDay, monthGrid } from "@/utils/calendar";

export interface CalendarEvent { id: string; title: string; startsAt: number; subtitle?: string }

/** Month view. Days with events show a dot; selecting a day lists its events. Sunday-first, mirrored in RTL. */
export function EventCalendar({ events }: { events: CalendarEvent[] }) {
  const { t, locale, formatDate } = useI18n();
  const today = new Date();
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [selected, setSelected] = useState(dayKey(today));
  const weeks = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor]);
  const byDay = useMemo(() => groupByDay(events, (e) => e.startsAt), [events]);
  // 1 Jan 2023 is a Sunday.
  const weekdays = Array.from({ length: 7 }, (_, i) => formatDate(new Date(2023, 0, 1 + i), { weekday: "short" }));
  const title = formatDate(new Date(cursor.year, cursor.month, 1), { month: "long", year: "numeric" });
  const timeOf = (ms: number) => formatDate(ms, { hour: "2-digit", minute: "2-digit" });
  const todayKey = dayKey(today);
  const dayEvents = [...(byDay.get(selected) ?? [])].sort((a, b) => a.startsAt - b.startsAt);

  function move(delta: number) {
    const d = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <Card>
        <div className="mb-3 flex items-center justify-between">
          <button type="button" onClick={() => move(-1)} aria-label={t("cal.prev")} className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-brand-50"><ChevronIcon className="rotate-180" /></button>
          <h2 className="font-semibold" aria-live="polite">{title}</h2>
          <button type="button" onClick={() => move(1)} aria-label={t("cal.next")} className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-brand-50"><ChevronIcon /></button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-500">
          {weekdays.map((d, i) => <div key={i} className="py-1">{d}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {weeks.flat().map((c) => {
            const count = byDay.get(c.key)?.length ?? 0;
            const isSelected = c.key === selected;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => setSelected(c.key)}
                aria-pressed={isSelected}
                aria-label={`${formatDate(c.date)}${count ? `, ${pluralize(locale, count, PLURALS.events)}` : ""}`}
                className={cn(
                  "relative flex h-12 flex-col items-center justify-center rounded-lg text-sm transition",
                  c.inMonth ? "text-ink-800 hover:bg-brand-50" : "text-slate-300 hover:bg-brand-50",
                  c.key === todayKey && !isSelected && "ring-1 ring-brand-400",
                  isSelected && "bg-brand-600 text-white hover:bg-brand-600",
                )}
              >
                {c.date.getDate()}
                {count > 0 && <span aria-hidden="true" className={cn("mt-0.5 h-1.5 w-1.5 rounded-full", isSelected ? "bg-white" : "bg-brand-500")} />}
              </button>
            );
          })}
        </div>
      </Card>
      <Card>
        <h3 className="mb-3 font-semibold">{formatDate(new Date(`${selected}T00:00:00`))}</h3>
        {dayEvents.length === 0 ? <p className="text-sm text-slate-500">{t("cal.noEvents")}</p> : (
          <ul className="divide-y divide-brand-50">
            {dayEvents.map((e) => (
              <li key={e.id} className="py-2.5">
                <p dir="auto" className="text-sm font-medium">{e.title}</p>
                <p dir="auto" className="text-xs text-slate-500">{timeOf(e.startsAt)}{e.subtitle ? ` · ${e.subtitle}` : ""}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}