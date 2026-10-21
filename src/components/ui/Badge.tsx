"use client";

import type { MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { cn } from "@/utils/format";

const tones = {
  gray: "bg-mist-200 text-ink-700",
  green: "bg-mint-100 text-mint-700",
  yellow: "bg-sun-100 text-sun-700",
  red: "bg-coral-100 text-coral-700",
  blue: "bg-brand-100 text-brand-700",
  sky: "bg-sky-100 text-sky-700",
  pink: "bg-blush-100 text-blush-700",
  orange: "bg-peach-100 text-peach-700",
} as const;
export type Tone = keyof typeof tones;

export function Badge({ tone = "gray", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", tones[tone])}>{children}</span>;
}

/** Maps domain statuses to a label key + tone so every screen shows them consistently. */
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