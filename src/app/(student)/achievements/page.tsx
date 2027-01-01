"use client";

import Link from "next/link";
import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard, StatGrid } from "@/components/ui/Card";
import { buttonClass } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/Section";
import { CheckIcon, TrophyIcon } from "@/components/ui/Icon";
import { DataTable } from "@/components/ui/DataTable";
import { useAsync } from "@/hooks/useAsync";
import { evaluateBadges, type BadgeId } from "@/lib/achievements/badges";
import { useAuth } from "@/lib/auth/AuthProvider";
import type { MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { loadAchievements } from "@/services/achievements";
import { cn } from "@/utils/format";
import { ClubIdentityMark, CountTicks } from "@/components/features/VisualIndex";

const BADGE_UI: Record<BadgeId, { name: MessageKey; desc: MessageKey }> = {
  first_event: { name: "bdg.first_event.name", desc: "bdg.first_event.desc" },
  regular: { name: "bdg.regular.name", desc: "bdg.regular.desc" },
  champion: { name: "bdg.champion.name", desc: "bdg.champion.desc" },
  explorer: { name: "bdg.explorer.name", desc: "bdg.explorer.desc" },
  voice: { name: "bdg.voice.name", desc: "bdg.voice.desc" },
  loud_voice: { name: "bdg.loud_voice.name", desc: "bdg.loud_voice.desc" },
  volunteer_10: { name: "bdg.volunteer_10.name", desc: "bdg.volunteer_10.desc" },
  volunteer_25: { name: "bdg.volunteer_25.name", desc: "bdg.volunteer_25.desc" },
  volunteer_50: { name: "bdg.volunteer_50.name", desc: "bdg.volunteer_50.desc" },
};

export default function AchievementsPage() {
  const { t, formatNumber } = useI18n();
  const { user } = useAuth();
  const uid = user!.uid;
  const { data, loading, error, reload } = useAsync(() => loadAchievements(uid), [uid]);

  return (
    <>
      <PageHeader
        title={t("nav.achievements")}
        description={t("ach.desc")}
        actions={data && data.stats.hours > 0 ? (
          <Link href="/achievements/certificate" className={buttonClass("primary", "md")}>{t("ach.certificate")}</Link>
        ) : undefined}
      />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {data && (
          <div className="space-y-8">
            <StatGrid>
              <StatCard label={t("ach.stat.events")} value={formatNumber(data.stats.eventsAttended)} visual={<CountTicks value={data.stats.eventsAttended} label={t("ach.stat.events")} />} />
              <StatCard label={t("ach.stat.hours")} value={formatNumber(data.stats.hours)} visual={<CountTicks value={data.stats.hours} label={t("ach.stat.hours")} />} />
              <StatCard label={t("ach.stat.clubs")} value={formatNumber(data.stats.clubsJoined)} />
              <StatCard label={t("ach.stat.assessments")} value={formatNumber(data.stats.assessmentsSubmitted)} />
            </StatGrid>

            <section>
              <SectionHeading title={t("ach.badges")} />
              <ul className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
                {evaluateBadges(data.stats).map((b) => {
                  const ui = BADGE_UI[b.id];
                  return (
                    <li key={b.id} className={cn("border-t-2 pt-4", b.earned ? "border-brass-700" : "border-line")}>
                      <div className="flex items-center gap-3">
                        <span aria-hidden="true" className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-control border", b.earned ? "border-brass-700 bg-brass-50 text-brass-700" : "border-line bg-surface text-muted")}>{b.earned ? <CheckIcon /> : <TrophyIcon />}</span>
                        <div className="min-w-0">
                          <p className="font-display text-xl font-semibold leading-snug text-ink-900">{t(ui.name)}</p>
                          <p className="text-sm leading-relaxed text-muted">{t(ui.desc)}</p>
                        </div>
                      </div>
                      <div className="mt-4 h-1 bg-faint" role="progressbar" aria-label={t(ui.name)} aria-valuemin={0} aria-valuemax={b.target} aria-valuenow={Math.min(b.value, b.target)}>
                        <div className={cn("h-1", b.earned ? "bg-brass-700" : "bg-pine-700")} style={{ width: `${b.ratio * 100}%` }} />
                      </div>
                      <p className={cn("mt-1.5 text-xs tabular-nums", b.earned ? "font-bold text-mint-700" : "font-medium text-muted")}>
                        {b.earned ? t("ach.earned") : t("ach.progress", { value: formatNumber(Math.min(b.value, b.target)), target: formatNumber(b.target) })}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section>
              <SectionHeading title={t("ach.hoursByClub")} />
              <DataTable
                caption={t("ach.hoursByClub")}
                rows={data.perClub.filter((c) => c.hours > 0)}
                rowKey={(c) => c.clubId}
                emptyTitle={t("ach.hoursEmpty.title")}
                emptyDescription={t("ach.hoursEmpty.desc")}
                columns={[
                  { header: t("ach.col.club"), cell: (c) => <span className="flex items-center gap-2.5"><ClubIdentityMark name={data.clubNames.get(c.clubId) ?? t("ach.unknownClub")} size="sm" /><span dir="auto" className="break-words font-medium">{data.clubNames.get(c.clubId) ?? t("ach.unknownClub")}</span></span> },
                  { header: t("ach.col.events"), cell: (c) => formatNumber(c.events) },
                  { header: t("ach.col.hours"), cell: (c) => formatNumber(c.hours) },
                ]}
              />
            </section>
          </div>
        )}
      </AsyncView>
    </>
  );
}