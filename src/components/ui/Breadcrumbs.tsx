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
    <nav aria-label={t("ui.breadcrumb")} className="mb-4">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-muted">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          const key = NAV_LABEL_KEYS[c.label];
          const text = key ? t(key) : c.label;
          return (
            <li key={`${c.label}-${i}`} className="flex items-center gap-1">
              {c.href && !last ? <Link href={c.href} className="rounded px-1 py-0.5 font-medium text-pine-700 underline-offset-4 hover:underline">{text}</Link> : <span dir="auto" aria-current={last ? "page" : undefined} className={last ? "font-bold text-ink-900" : undefined}>{text}</span>}
              {!last && <ChevronIcon className="h-3.5 w-3.5 text-brass-500" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}