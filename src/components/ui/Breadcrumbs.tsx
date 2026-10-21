"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { NAV_LABEL_KEYS } from "@/lib/i18n/navLabels";
import { ChevronIcon } from "./Icon";

export interface Crumb { label: string; href?: string }

/** The last crumb is the current page (no link). Chevrons mirror automatically in RTL. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t("ui.breadcrumb")} className="mb-3">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-slate-500">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          const key = NAV_LABEL_KEYS[c.label];
          const text = key ? t(key) : c.label;
          return (
            <li key={`${c.label}-${i}`} className="flex items-center gap-1">
              {c.href && !last ? <Link href={c.href} className="hover:text-brand-700 hover:underline">{text}</Link> : <span dir="auto" aria-current={last ? "page" : undefined} className={last ? "font-medium text-ink-800" : undefined}>{text}</span>}
              {!last && <ChevronIcon className="h-3.5 w-3.5 text-slate-300" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}