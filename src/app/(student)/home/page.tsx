"use client";

import Link from "next/link";
import { AsyncView } from "@/components/features/AsyncView";
import { ClubCard } from "@/components/features/ClubCard";
import { WeekRhythm } from "@/components/features/SemesterTableScene";
import { ClubIdentityMark, CountTicks } from "@/components/features/VisualIndex";
import { StatCard, StatGrid } from "@/components/ui/Card";
import { SectionHeading } from "@/components/ui/Section";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { listOpenAssessmentsFor } from "@/services/assessments";
import { listAllEvents } from "@/services/clubItems";
import { listActiveClubs } from "@/services/clubs";
import { listCategories } from "@/services/categories";
import { listMyMemberships } from "@/services/memberships";
import { listMyPendingAssignments } from "@/services/assignments";
import { formatDate } from "@/utils/format";
import { recommendClubs } from "@/utils/recommend";

export default function StudentHome() {
  const { t, locale } = useI18n();
  const { profile, user } = useAuth();
  const uid = user!.uid;
  const { data, loading, error, reload } = useAsync(async () => {
    const [memberships, clubs, categories, events, assignments] = await Promise.all([
      listMyMemberships(uid), listActiveClubs(), listCategories(), listAllEvents(), listMyPendingAssignments(uid),
    ]);
    const approved = memberships.filter((m) => m.status === "approved").map((m) => m.clubId);
    const assessments = await listOpenAssessmentsFor(uid, approved);
    return { memberships, clubs, categories, events, approved, assessments, assignments };
  }, [uid]);

  return (
    <>
      <header className="mb-8">
        <p className="eyebrow">{t("home.eyebrow")}</p>
        <h1 dir="auto" className="mt-2 text-display-sm text-ink-900 sm:text-display-md">{t("home.hello", { name: profile?.name.split(" ")[0] ?? "" })}</h1>
        <p className="mt-2 max-w-reading leading-relaxed text-muted">{t("home.sub")}</p>
      </header>
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {data && (() => {
          const { memberships, clubs, categories, events, approved, assessments, assignments } = data;
          const clubName = new Map(clubs.map((c) => [c.id, c.name]));
          const catName = new Map(categories.map((c) => [c.id, c.name]));
          const todo = assessments.filter((a) => !a.submitted).length;
          const upcoming = events.filter((e) => e.startsAt >= Date.now() && approved.includes(e.clubId)).slice(0, 4);
          const picks = recommendClubs(clubs, categories, profile?.interests ?? [], new Set(memberships.map((m) => m.clubId)));
          return (
            <div className="space-y-10">
              {assignments.length > 0 && (
                <Alert tone="warning" action={<Link href="/notifications" className={buttonClass("secondary", "sm")}>{t("home.review")}</Link>}>
                  {t("home.nomination")}
                </Alert>
              )}
              <StatGrid className="lg:grid-cols-3">
                <StatCard label={t("home.stat.joined")} value={approved.length} visual={<CountTicks value={approved.length} label={`${t("home.stat.joined")} ${approved.length}`} />} />
                <StatCard label={t("home.stat.pending")} value={memberships.filter((m) => m.status === "pending").length} visual={<CountTicks value={memberships.filter((m) => m.status === "pending").length} label={t("home.stat.pending")} />} />
                <StatCard label={t("home.stat.toComplete")} value={todo} hint={todo ? t("home.hint.about2") : t("home.hint.done")} visual={<CountTicks value={todo} label={`${t("home.stat.toComplete")} ${todo}`} />} />
              </StatGrid>
              {todo > 0 && (
                <Alert tone="info" action={<Link href="/assessment" className={buttonClass("primary", "sm")}>{t("home.start")}</Link>}>
                  {pluralize(locale, todo, PLURALS.weeklyWaiting)}
                </Alert>
              )}
              <section>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <SectionHeading title={t("home.upcoming")} />
                  <WeekRhythm active={upcoming.map((e) => new Date(e.startsAt).getDay())} label={t("home.upcoming")} />
                </div>
                {upcoming.length === 0 ? <EmptyState title={t("ev.noUpcoming")} description={t("home.noUp.desc")} /> : (
                  <ul className="divide-y divide-line border-y border-line">
                    {upcoming.map((e) => (
                      <li key={e.id} className="flex items-baseline gap-4 py-4">
                        <span aria-hidden="true" className="w-12 shrink-0 border-s-2 border-brass-700 ps-2.5 font-display text-3xl font-semibold leading-none tabular-nums text-ink-900">{new Date(e.startsAt).getDate()}</span>
                        <div className="min-w-0">
                          <p dir="auto" className="break-words font-bold text-ink-900">{e.title}</p>
                          <p dir="auto" className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 break-words text-sm text-muted"><ClubIdentityMark name={clubName.get(e.clubId) ?? ""} size="sm" className="h-7 w-7 text-xs" /><span>{clubName.get(e.clubId)} · {formatDate(e.startsAt)}{e.location ? ` · ${e.location}` : ""}</span></p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section>
                <SectionHeading title={t("home.maybe")} />
                {picks.length === 0 ? (
                  <EmptyState title={t("home.noSug.title")} description={t("home.noSug.desc")} action={<Link href="/clubs" className={buttonClass("secondary", "sm")}>{t("asm.explore")}</Link>} />
                ) : (
                  <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">{picks.map((c) => <ClubCard key={c.id} club={c} categoryName={catName.get(c.categoryId)} />)}</div>
                )}
              </section>
            </div>
          );
        })()}
      </AsyncView>
    </>
  );
}