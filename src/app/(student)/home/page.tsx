"use client";

import Link from "next/link";
import { AsyncView } from "@/components/features/AsyncView";
import { ClubCard } from "@/components/features/ClubCard";
import { Card, StatCard } from "@/components/ui/Card";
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
import { accentNameFor } from "@/utils/accent";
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
      <section className="relative mb-6 overflow-hidden rounded-3xl bg-brand-500 p-6 text-white shadow-glow sm:p-8">
        <span aria-hidden="true" className="absolute -end-10 -top-16 h-56 w-56 rounded-full bg-brand-400/70" />
        <span aria-hidden="true" className="absolute -bottom-16 end-1/3 h-40 w-40 rounded-full bg-brand-600/60" />
        <span aria-hidden="true" className="absolute end-12 top-10 h-4 w-4 rounded-full bg-sun-400" />
        <div className="relative max-w-lg">
          <h1 dir="auto" className="font-display text-3xl font-black sm:text-4xl">{t("home.hello", { name: profile?.name.split(" ")[0] ?? "" })}</h1>
          <p className="mt-2 text-brand-50">{t("home.sub")}</p>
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
                <Card tone="violet" className="border-brand-200">
                  {t("home.nomination")} <Link href="/notifications" className="font-medium text-brand-700 underline">{t("home.review")}</Link>
                </Card>
              )}
              <div className="grid gap-4 sm:grid-cols-3">
                <StatCard label={t("home.stat.joined")} value={approved.length} />
                <StatCard label={t("home.stat.pending")} value={memberships.filter((m) => m.status === "pending").length} />
                <StatCard label={t("home.stat.toComplete")} value={todo} hint={todo ? t("home.hint.about2") : t("home.hint.done")} />
              </div>
              {todo > 0 && (
                <Card tone="sun" className="flex items-center justify-between">
                  <span>{pluralize(locale, todo, PLURALS.weeklyWaiting)}</span>
                  <Link href="/assessment" className="text-sm font-medium text-brand-600 hover:underline">{t("home.start")}</Link>
                </Card>
              )}
              <section>
                <h2 className="mb-3 font-display text-xl font-black">{t("home.upcoming")}</h2>
                {upcoming.length === 0 ? <EmptyState title={t("ev.noUpcoming")} description={t("home.noUp.desc")} /> : (
                  <ul className="space-y-2">
                    {upcoming.map((e) => (
                      <li key={e.id}><Card tone={accentNameFor(e.title)} className="lift"><p dir="auto" className="font-medium">{e.title}</p><p dir="auto" className="text-sm text-ink-700">{clubName.get(e.clubId)} · {formatDate(e.startsAt)}{e.location ? ` · ${e.location}` : ""}</p></Card></li>
                    ))}
                  </ul>
                )}
              </section>
              <section>
                <h2 className="mb-3 font-display text-xl font-black">{t("home.maybe")}</h2>
                {picks.length === 0 ? (
                  <EmptyState title={t("home.noSug.title")} description={t("home.noSug.desc")} action={<Link href="/clubs" className="text-sm font-medium text-brand-600 hover:underline">{t("asm.explore")}</Link>} />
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