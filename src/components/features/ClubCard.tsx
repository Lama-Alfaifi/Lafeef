"use client";

import Link from "next/link";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { ArrowIcon } from "@/components/ui/Icon";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { Club, MembershipStatus } from "@/types";
import { accentFor } from "@/utils/accent";
import { cn, initials } from "@/utils/format";

/** Club discovery card: arch header, identity, status stamps, footer slot. */
export function ClubCard({ club, categoryName, membershipStatus, footer }: { club: Club; categoryName?: string; membershipStatus?: MembershipStatus; footer?: React.ReactNode }) {
  const { t } = useI18n();
  const a = accentFor(club.name);
  return (
    <article className="lift flex h-full flex-col overflow-hidden rounded-arch border border-line bg-surface shadow-card">
      <div aria-hidden="true" className={cn("relative h-20 shrink-0", a.softBg)}>
        <span className={cn("absolute end-8 top-0 h-16 w-12 rounded-b-full border border-current opacity-30", a.text)} />
        <span className={cn("absolute end-24 top-0 h-10 w-8 rounded-b-full border border-current opacity-20", a.text)} />
      </div>
      <div className="flex flex-1 flex-col p-5 pt-0">
        <div className="flex items-end gap-3">
          {club.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img loading="lazy" decoding="async" src={club.logoUrl} alt="" className="-mt-7 h-14 w-12 rounded-t-full rounded-b-control object-cover ring-2 ring-surface" />
          ) : (
            <span aria-hidden="true" className={cn("-mt-7 flex h-14 w-12 shrink-0 items-center justify-center rounded-t-full rounded-b-control font-display text-lg font-bold ring-2 ring-surface", a.softBg, a.text)}>{initials(club.name)}</span>
          )}
          <div className="min-w-0 pt-2">
            <Link href={`/clubs/${club.id}`} dir="auto" title={club.name} className="block break-words font-bold leading-snug text-ink-900 underline-offset-4 hover:text-pine-700 hover:underline">{club.name}</Link>
          </div>
        </div>
        {(categoryName || membershipStatus) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {categoryName && <Badge tone="blue">{categoryName}</Badge>}
            {membershipStatus && <StatusBadge status={membershipStatus} />}
          </div>
        )}
        <p dir="auto" className="mt-3 line-clamp-3 flex-1 text-sm leading-relaxed text-muted">{club.description}</p>
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3">
          <Link href={`/clubs/${club.id}`} className="inline-flex min-h-9 items-center gap-1.5 text-sm font-bold text-pine-700 underline-offset-4 hover:underline">
            {t("cl.view")} <ArrowIcon className="h-4 w-4 rtl:rotate-180" />
          </Link>
          {footer}
        </div>
      </div>
    </article>
  );
}
