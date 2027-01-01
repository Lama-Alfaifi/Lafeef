"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { cn } from "@/utils/format";
import { Button } from "./Button";
import { AlertIcon } from "./Icon";
import { StateArtwork } from "@/components/features/VisualIndex";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-card bg-faint", className)} aria-hidden="true" />;
}

/** Loading placeholder shaped like a content card. */
export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-3 border-y border-line bg-surface p-5", className)} aria-hidden="true">
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-4/5" />
    </div>
  );
}

/** Loading placeholder shaped like a table. */
export function SkeletonTable({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2 border-y border-line bg-surface p-4" aria-hidden="true">
      <Skeleton className="h-8 w-full" />
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
    </div>
  );
}

export type EmptyVariant = "no-data" | "no-results" | "below-threshold" | "no-permission";

/**
 * Empty state. `variant` distinguishes truly-empty from search-no-results,
 * privacy-threshold and no-permission so copy/icons never conflate them.
 * The title/description text always carries the meaning; the icon is decorative.
 */
export function EmptyState({ title, description, action, icon, variant = "no-data" }: { title: string; description?: string; action?: React.ReactNode; icon?: React.ReactNode; variant?: EmptyVariant }) {
  return (
    <div className="border-y border-line px-6 py-12 text-center">
      <div className="mb-4 flex justify-center text-muted">{icon ?? <StateArtwork variant={variant} />}</div>
      <p className="font-display text-xl font-semibold text-ink-900">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** `message` must already be user-safe (see `toUserMessage`). */
export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="border-y border-clay-200 bg-clay-50 px-6 py-10 text-center">
      <span className="mb-3 flex justify-center text-clay-700"><AlertIcon /></span>
      <p className="mx-auto max-w-md text-sm font-semibold leading-relaxed text-clay-700">{message ?? t("err.generic")}</p>
      {onRetry && <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>{t("common.tryAgain")}</Button>}
    </div>
  );
}
