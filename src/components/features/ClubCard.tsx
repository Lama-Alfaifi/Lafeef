"use client";

import Link from "next/link";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { Club, MembershipStatus } from "@/types";
import { accentFor } from "@/utils/accent";
import { cn, initials } from "@/utils/format";

export function ClubCard({ club, categoryName, membershipStatus, footer }: { club: Club; categoryName?: string; membershipStatus?: MembershipStatus; footer?: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <article className="lift flex flex-col overflow-hidden rounded-3xl border-2 border-white bg-white shadow-card">
      <div aria-hidden="true" className={cn("relative h-16", accentFor(club.name).solidBg)}>
        <span className="absolute -end-4 -top-6 h-20 w-20 rounded-full bg-white/25" />
        <span className="absolute bottom-2 end-14 h-5 w-5 rounded-full bg-white/30" />
      </div>
      <div className="flex flex-1 flex-col p-5 pt-0">
        <div className="flex items-end gap-3">
          {club.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={club.logoUrl} alt="" className="-mt-6 h-14 w-14 rounded-2xl object-cover ring-4 ring-white" />
          ) : (
            <span aria-hidden="true" className={cn("-mt-6 flex h-14 w-14 items-center justify-center rounded-2xl font-display text-lg font-black ring-4 ring-white", accentFor(club.name).softBg, accentFor(club.name).text)}>{initials(club.name)}</span>
          )}
          <div className="mt-1 min-w-0">
            <Link href={`/clubs/${club.id}`} dir="auto" className="block truncate font-display font-black text-ink-900 hover:text-brand-700">{club.name}</Link>
            <div className="mt-0.5 flex flex-wrap gap-1">
              {categoryName && <Badge tone="blue">{categoryName}</Badge>}
              {membershipStatus && <StatusBadge status={membershipStatus} />}
            </div>
          </div>
        </div>
        <p dir="auto" className="mt-3 line-clamp-3 flex-1 text-sm text-ink-700">{club.description}</p>
        <div className="mt-4 flex items-center justify-between">
          <Link href={`/clubs/${club.id}`} className="text-sm font-bold text-brand-700 hover:underline">{t("cl.view")}</Link>
          {footer}
        </div>
      </div>
    </article>
  );
}