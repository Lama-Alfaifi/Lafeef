"use client";

import type { MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { cn } from "@/utils/format";

// Stamp-like pill: tinted fill, hairline edge, dot + text (never colour alone).
const tones = {
  gray: "border-line bg-faint text-muted",
  green: "border-mint-200 bg-mint-100 text-mint-700",
  yellow: "border-brass-200 bg-brass-100 text-brass-700",
  red: "border-clay-200 bg-clay-100 text-clay-700",
  blue: "border-pine-200 bg-pine-100 text-pine-700",
  sky: "border-sky-200 bg-sky-100 text-sky-700",
  pink: "border-blush-200 bg-blush-100 text-blush-700",
  orange: "border-peach-200 bg-peach-100 text-peach-700",
} as const;
export type Tone = keyof typeof tones;

export function Badge({ tone = "gray", children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold", tones[tone])}>
      <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      {children}
    </span>
  );
}

/** Domain status -> translated label + tone, consistent on every screen. */
const STATUS: Record<string, { key: MessageKey; tone: Tone }> = {
  pending: { key: "status.pending", tone: "yellow" },
  approved: { key: "status.approved", tone: "green" },
  rejected: { key: "status.rejected", tone: "red" },
  removed: { key: "status.removed", tone: "gray" },
  accepted: { key: "status.accepted", tone: "green" },
  declined: { key: "status.declined", tone: "red" },
  active: { key: "status.active", tone: "green" },
  inactive: { key: "status.inactive", tone: "gray" },
  not_started: { key: "rec.status.not_started", tone: "gray" },
  in_progress: { key: "rec.status.in_progress", tone: "blue" },
  completed: { key: "rec.status.completed", tone: "green" },
  dismissed: { key: "rec.status.dismissed", tone: "gray" },
  improving: { key: "status.improving", tone: "green" },
  stable: { key: "status.stable", tone: "gray" },
  declining: { key: "status.declining", tone: "red" },
};

export function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const s = STATUS[status];
  return <Badge tone={s?.tone ?? "gray"}>{s ? t(s.key) : status}</Badge>;
}
