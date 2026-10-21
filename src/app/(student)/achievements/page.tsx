"use client";

import Link from "next/link";
import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { useAsync } from "@/hooks/useAsync";
import { evaluateBadges, type BadgeId } from "@/lib/achievements/badges";
import { useAuth } from "@/lib/auth/AuthProvider";
import type { MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { loadAchievements } from "@/services/achievements";
import { cn } from "@/utils/format";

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
          <Link href="/achievements/certificate" className="inline-flex items-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">{t("ach.certificate")}</Link>
        ) : undefined}
      />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {data && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard label={t("ach.stat.events")} value={formatNumber(data.stats.eventsAttended)} />
              <StatCard label={t("ach.stat.hours")} value={formatNumber(data.stats.hours)} />
              <StatCard label={t("ach.stat.clubs")} value={formatNumber(data.stats.clubsJoined)} />
              <StatCard label={t("ach.stat.assessments")} value={formatNumber(data.stats.assessmentsSubmitted)} />
            </div>

            <section>
              <h2 className="mb-3 font-semibold">{t("ach.badges")}</h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {evaluateBadges(data.stats).map((b) => {
                  const ui = BADGE_UI[b.id];
                  return (
                    <li key={b.id} className={cn("rounded-xl border p-4", b.earned ? "border-mint-200 bg-white shadow-card" : "border-brand-100 bg-white/60")}>
                      <div className="flex items-center gap-3">
                        <span aria-hidden="true" className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-xl font-bold text-mint-700", b.earned ? "bg-mint-100" : "bg-mist-200 opacity-60 grayscale")}>{b.earned ? "✓" : "—"}</span>
                        <div className="min-w-0">
                          <p className="font-semibold text-ink-900">{t(ui.name)}</p>
                          <p className="text-sm text-slate-500">{t(ui.desc)}</p>
                        </div>
                      </div>
                      <div className="mt-3 h-1.5 rounded-full bg-mist-100" role="progressbar" aria-valuemin={0} aria-valuemax={b.target} aria-valuenow={Math.min(b.value, b.target)}>
                        <div className={cn("h-1.5 rounded-full", b.earned ? "bg-mint-600" : "bg-brand-500")} style={{ width: `${b.ratio * 100}%` }} />
                      </div>
                      <p className={cn("mt-1 text-xs", b.earned ? "font-medium text-mint-700" : "text-slate-500")}>
                        {b.earned ? t("ach.earned") : t("ach.progress", { value: formatNumber(Math.min(b.value, b.target)), target: formatNumber(b.target) })}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section>
              <h2 className="mb-3 font-semibold">{t("ach.hoursByClub")}</h2>
              <DataTable
                rows={data.perClub.filter((c) => c.hours > 0)}
                rowKey={(c) => c.clubId}
                emptyTitle={t("ach.hoursEmpty.title")}
                emptyDescription={t("ach.hoursEmpty.desc")}
                columns={[
                  { header: t("ach.col.club"), cell: (c) => <span dir="auto" className="font-medium">{data.clubNames.get(c.clubId) ?? t("ach.unknownClub")}</span> },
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