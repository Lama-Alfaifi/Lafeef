"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { cn } from "@/utils/format";
import { Button } from "./Button";
import { AlertIcon, InboxIcon } from "./Icon";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-brand-100/70", className)} aria-hidden="true" />;
}

/** Loading placeholder shaped like a content card. */
export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-3 rounded-2xl border border-white/80 bg-white p-5 shadow-card", className)} aria-hidden="true">
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-4/5" />
    </div>
  );
}

/** Loading placeholder shaped like a table. */
export function SkeletonTable({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2 rounded-2xl border border-white/80 bg-white p-4 shadow-card" aria-hidden="true">
      <Skeleton className="h-8 w-full" />
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
    </div>
  );
}

export function EmptyState({ title, description, action, icon }: { title: string; description?: string; action?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border-2 border-dashed border-brand-200 bg-white/70 px-6 py-12 text-center">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-sun-100 text-sun-700 -rotate-6">{icon ?? <InboxIcon />}</div>
      <p className="font-medium text-ink-800">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** `message` must already be user-safe (see `toUserMessage`). */
export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="flex flex-col items-center rounded-3xl border border-coral-200 bg-coral-50 px-6 py-10 text-center">
      <AlertIcon className="mb-2 text-coral-500" />
      <p className="text-sm text-coral-700">{message ?? t("err.generic")}</p>
      {onRetry && <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>{t("common.tryAgain")}</Button>}
    </div>
  );
}