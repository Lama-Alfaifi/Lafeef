"use client";

import { StatusBadge } from "@/components/ui/Badge";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import type { MetricCardData } from "@/utils/metricView";
import { RATING_MAX } from "@/utils/constants";
import { cn } from "@/utils/format";

const TONE = { improving: "text-mint-700", declining: "text-coral-700", stable: "text-ink-700" } as const;
const ARROW = { improving: "↑", declining: "↓", stable: "→" } as const;
const WORD = { improving: "metric.up", declining: "metric.down", stable: "metric.unchanged" } as const;

/** One metric for one week: current score, previous score and the difference. Trend labels are deterministic (±0.3 rule). */
export function MetricCard({ card }: { card: MetricCardData }) {
  const { t, locale } = useI18n();
  const d = card.direction;
  return (
    <article className="flex flex-col rounded-xl border border-brand-100 bg-white p-4 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <h3 dir="auto" className="line-clamp-2 text-sm font-medium text-ink-700" title={card.label}>{card.label}</h3>
        {d && <StatusBadge status={d} />}
      </div>
      <p dir="ltr" className="mt-2 text-start text-3xl font-semibold text-ink-900">{card.current.toFixed(1)}<span className="text-base font-normal text-slate-400"> / {RATING_MAX}</span></p>
      <div className="mt-2 h-1.5 rounded-full bg-mist-100" aria-hidden="true">
        <div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${(card.current / RATING_MAX) * 100}%` }} />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div>
          <dt className="text-slate-500">{t("metric.prev")}</dt>
          <dd className="mt-0.5 font-medium text-ink-800">{card.previous === null ? "—" : card.previous.toFixed(1)}</dd>
        </div>
        <div>
          <dt className="text-slate-500">{t("metric.diff")}</dt>
          <dd className={cn("mt-0.5 font-medium", d ? TONE[d] : "text-slate-500")}>
            {card.change === null || !d ? "—" : <><span aria-hidden="true">{ARROW[d]} </span><span dir="ltr">{card.change > 0 ? "+" : ""}{card.change.toFixed(1)}</span><span className="sr-only"> ({t(WORD[d])})</span></>}
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-slate-400">{pluralize(locale, card.responseCount, PLURALS.responses)}</p>
    </article>
  );
}