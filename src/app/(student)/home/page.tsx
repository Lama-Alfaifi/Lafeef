"use client";

import Link from "next/link";
import { AsyncView } from "@/components/features/AsyncView";
import { ClubCard } from "@/components/features/ClubCard";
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
      <section className="relative mb-6 overflow-hidden rounded-arch bg-pine-900 p-6 text-canvas shadow-pop sm:p-8">
        <span aria-hidden="true" className="absolute -end-14 -top-12 h-64 w-44 rounded-t-full border border-brass-400/40" />
        <span aria-hidden="true" className="absolute end-10 -top-4 h-64 w-28 rounded-t-full border border-brass-400/25" />
        <div className="relative max-w-lg">
          <p className="text-eyebrow uppercase text-brass-200">{t("home.eyebrow")}</p>
          <h1 dir="auto" className="mt-2 text-display-sm sm:text-display-md">{t("home.hello", { name: profile?.name.split(" ")[0] ?? "" })}</h1>
          <p className="mt-2 leading-relaxed text-pine-100">{t("home.sub")}</p>
        </div>
      </section>
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {data && (() => {
          const { memberships, clubs, categories, events, approved, assessments, assignments } = data;
          const clubName = new Map(clubs.map((c) => [c.id, c.name]));
          const catName = new Map(categories.map((c) => [c.id, c.name]));
          const todo = assessments.filter((a) => !a.submitted).length;
          const upcoming = events.filter((e) => e.startsAt >= Date.now() && approved.includes(e.clubId)).slice(0, 4);
          const picks = recommendClubs(clubs, categories, profile?.interests ?? [], new Set(memberships.map((m) => m.clubId)));
          return (
            <div className="space-y-6">
              {assignments.length > 0 && (
                <Alert tone="warning" action={<Link href="/notifications" className={buttonClass("secondary", "sm")}>{t("home.review")}</Link>}>
                  {t("home.nomination")}
                </Alert>
              )}
              <StatGrid className="lg:grid-cols-3">
                <StatCard label={t("home.stat.joined")} value={approved.length} />
                <StatCard label={t("home.stat.pending")} value={memberships.filter((m) => m.status === "pending").length} />
                <StatCard label={t("home.stat.toComplete")} value={todo} hint={todo ? t("home.hint.about2") : t("home.hint.done")} />
              </StatGrid>
              {todo > 0 && (
                <Alert tone="info" action={<Link href="/assessment" className={buttonClass("primary", "sm")}>{t("home.start")}</Link>}>
                  {pluralize(locale, todo, PLURALS.weeklyWaiting)}
                </Alert>
              )}
              <section>
                <SectionHeading title={t("home.upcoming")} />
                {upcoming.length === 0 ? <EmptyState title={t("ev.noUpcoming")} description={t("home.noUp.desc")} /> : (
                  <ul className="divide-y divide-line rounded-card border border-line bg-surface px-5 shadow-card">
                    {upcoming.map((e) => (
                      <li key={e.id} className="flex items-center gap-4 py-4">
                        <span aria-hidden="true" className="flex h-12 w-10 shrink-0 items-center justify-center rounded-t-full rounded-b-control border border-line bg-brass-100 font-display text-sm font-bold tabular-nums text-brass-700">{new Date(e.startsAt).getDate()}</span>
                        <div className="min-w-0">
                          <p dir="auto" className="break-words font-bold text-ink-900">{e.title}</p>
                          <p dir="auto" className="mt-0.5 break-words text-sm text-muted">{clubName.get(e.clubId)} · {formatDate(e.startsAt)}{e.location ? ` · ${e.location}` : ""}</p>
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
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{picks.map((c) => <ClubCard key={c.id} club={c} categoryName={catName.get(c.categoryId)} />)}</div>
                )}
              </section>
            </div>
          );
        })()}
      </AsyncView>
    </>
  );
}