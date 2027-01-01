"use client";

import Link from "next/link";
import { StatusBadge } from "@/components/ui/Badge";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { Club, MembershipStatus } from "@/types";
import { CategoryMotif, ClubIdentityMark } from "@/components/features/VisualIndex";

/**
 * Club directory entry: name set as a heading, category as a plain line,
 * description as prose. Reads as an index entry, not a product card.
 */
export function ClubCard({ club, categoryName, membershipStatus, footer }: { club: Club; categoryName?: string; membershipStatus?: MembershipStatus; footer?: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <article className="flex h-full flex-col border-t-2 border-ink-900 pt-4">
      {club.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img loading="lazy" decoding="async" src={club.coverUrl} alt="" className="mb-4 h-28 w-full rounded-control border border-line object-cover" />
      ) : (
        <div aria-hidden="true" className="relative mb-4 h-28 overflow-hidden rounded-control border border-line bg-surface">
          <CategoryMotif seed={`${club.name}-${categoryName ?? ""}`} className="absolute inset-0 h-full w-full" />
        </div>
      )}
      <div className="flex items-start gap-3">
        <ClubIdentityMark name={club.name} logoUrl={club.logoUrl} />
        <div className="min-w-0">
          <h3 className="font-display text-2xl font-semibold leading-snug">
            <Link href={`/clubs/${club.id}`} dir="auto" title={club.name} className="break-words text-ink-900 underline-offset-4 hover:text-brass-700 hover:underline">{club.name}</Link>
          </h3>
          {(categoryName || membershipStatus) && (
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              {categoryName && <span className="inline-flex items-center gap-2"><CategoryMotif seed={categoryName} className="h-5 w-10" /><span dir="auto">{categoryName}</span></span>}
              {membershipStatus && <StatusBadge status={membershipStatus} />}
            </p>
          )}
        </div>
      </div>
      <p dir="auto" className="mt-3 line-clamp-2 flex-1 text-[15px] leading-relaxed text-muted">{club.description}</p>
      <div className="mt-4 flex items-center justify-between gap-3">
        <Link href={`/clubs/${club.id}`} className="inline-flex min-h-11 items-center text-[15px] font-semibold text-pine-800 underline-offset-4 hover:underline">
          {t("cl.view")}
        </Link>
        {footer}
      </div>
    </article>
  );
}
