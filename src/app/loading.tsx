"use client";

import { Skeleton, SkeletonCard } from "@/components/ui/States";
import { useI18n } from "@/lib/i18n/I18nProvider";

/** Shown by Next.js while a route segment is loading. */
export default function Loading() {
  const { t } = useI18n();
  return (
    <div className="mx-auto w-full max-w-shell space-y-4 px-4 py-8 sm:px-6" role="status" aria-label={t("ld.aria")}>
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-10 w-64 max-w-full" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
      </div>
      <Skeleton className="h-48 w-full" />
    </div>
  );
}
