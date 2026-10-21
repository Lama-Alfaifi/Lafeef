"use client";

import { Skeleton, SkeletonCard } from "@/components/ui/States";
import { useI18n } from "@/lib/i18n/I18nProvider";

/** Shown by Next.js while a route segment is loading. */
export default function Loading() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-8" role="status" aria-label={t("ld.aria")}>
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-4 sm:grid-cols-3">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    </div>
  );
}