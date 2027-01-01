"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PublicStats } from "@/app/api/public/stats/route";
import { SemesterTableScene } from "@/components/features/SemesterTableScene";
import { CategoryMotif, ClubIdentityMark, CountTicks } from "@/components/features/VisualIndex";
import { CalendarIcon, ChartIcon, ClipboardIcon, CompassIcon, FileIcon, FlagIcon, UsersIcon } from "@/components/ui/Icon";
import { SupportButton } from "@/components/features/SupportButton";
import { buttonClass } from "@/components/ui/Button";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { Logo } from "@/components/ui/Logo";
import { useAuth } from "@/lib/auth/AuthProvider";
import { FullPageSpinner } from "@/lib/auth/RoleGuard";
import { intlLocale, type MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ROLE_HOME } from "@/utils/constants";

/** Counts up once when it first appears. Respects reduced motion and shows the final value straight away. */
function CountUp({ value }: { value: number }) {
  const { formatNumber } = useI18n();
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || value === 0) {
      setShown(value);
      return;
    }
    let frame = 0;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / 900);
        setShown(Math.round(value * (1 - (1 - t) ** 3)));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);
  return <span ref={ref}>{formatNumber(shown)}</span>;
}

export default function LandingPage() {
  const { user, profile, loading, emailEligibility } = useAuth();
  const { t, locale } = useI18n();
  const router = useRouter();
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [statsFailed, setStatsFailed] = useState(false);

  // English keeps the 24h style it always had; Arabic uses Latin digits to match the rest of the app.
  const fmtLocale = locale === "ar" ? intlLocale("ar") : "en-GB";
  const { dayMonth, time } = useMemo(() => {
    const dm = new Intl.DateTimeFormat(fmtLocale, { day: "numeric", month: "short" });
    const tm = new Intl.DateTimeFormat(fmtLocale, { hour: "2-digit", minute: "2-digit" });
    return {
      dayMonth: (ms: number) => {
        const parts = dm.formatToParts(ms);
        return {
          day: parts.find((p) => p.type === "day")?.value ?? "",
          month: parts.find((p) => p.type === "month")?.value ?? "",
        };
      },
      time: (ms: number) => tm.format(ms),
    };
  }, [fmtLocale]);

  useEffect(() => {
    if (!loading && user && profile && emailEligibility.ok) router.replace(ROLE_HOME[profile.role]);
  }, [loading, user, profile, emailEligibility, router]);

  useEffect(() => {
    const ctl = new AbortController();
    fetch("/api/public/stats", { signal: ctl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<PublicStats>) : Promise.reject(new Error(String(r.status)))))
      .then(setStats)
      .catch((e: unknown) => {
        if (!(e instanceof DOMException && e.name === "AbortError")) setStatsFailed(true);
      });
    return () => ctl.abort();
  }, []);

  if (loading || (user && emailEligibility.ok)) return <FullPageSpinner />;

  const n = (pick: (s: PublicStats) => number) => (stats ? pick(stats) : null);

  const statCards: { key: string; label: MessageKey; hint: MessageKey; value: number | null }[] = [
    { key: "students", label: "landing.stat.students", hint: "landing.hint.students", value: n((s) => s.students) },
    { key: "clubs", label: "landing.stat.clubs", hint: "landing.hint.clubs", value: n((s) => s.clubs) },
    { key: "events", label: "landing.stat.events", hint: "landing.hint.events", value: n((s) => s.events) },
    { key: "improvements", label: "landing.stat.improvements", hint: "landing.hint.improvements", value: n((s) => s.improvements) },
  ];

  const roleCards: { key: string; title: MessageKey; body: MessageKey; steps: { label: MessageKey; Icon: typeof CompassIcon }[] }[] = [
    { key: "student", title: "landing.roles.student.title", body: "landing.roles.student.body", steps: [{ label: "nav.exploreClubs", Icon: CompassIcon }, { label: "nav.events", Icon: CalendarIcon }, { label: "nav.weeklyAssessment", Icon: ClipboardIcon }] },
    { key: "president", title: "landing.roles.president.title", body: "landing.roles.president.body", steps: [{ label: "nav.members", Icon: UsersIcon }, { label: "nav.analytics", Icon: ChartIcon }, { label: "nav.recommendations", Icon: FlagIcon }] },
    { key: "admin", title: "landing.roles.admin.title", body: "landing.roles.admin.body", steps: [{ label: "nav.clubs", Icon: FlagIcon }, { label: "nav.analytics", Icon: ChartIcon }, { label: "nav.reports", Icon: FileIcon }] },
  ];

  return (
    <div className="min-h-screen overflow-x-clip">
      <a href="#main" className="skip-link">{t("common.skip")}</a>

      <header className="sticky top-0 z-30 border-b border-line bg-canvas">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <Link href="/" aria-label={t("common.homeAria")} className="rounded-control"><Logo /></Link>
          <nav aria-label={t("landing.sections")} className="hidden items-center gap-1 text-[15px] text-muted md:flex">
            <a href="#numbers" className="rounded-control px-3 py-2 underline-offset-4 hover:text-ink-900 hover:underline">{t("landing.nav.numbers")}</a>
            <a href="#clubs" className="rounded-control px-3 py-2 underline-offset-4 hover:text-ink-900 hover:underline">{t("nav.clubs")}</a>
            <a href="#events" className="rounded-control px-3 py-2 underline-offset-4 hover:text-ink-900 hover:underline">{t("nav.events")}</a>
          </nav>
          <div className="flex items-center gap-2">
            <LanguageToggle />
            <SupportButton compact className="hidden sm:block" />
            <Link href="/login" className={buttonClass("secondary", "md", "hidden sm:inline-flex")}>{t("common.login")}</Link>
            <Link href="/signup" className={buttonClass("primary", "md")}>{t("common.signup")}</Link>
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 pb-24 focus:outline-none sm:px-8">
        {/* Opening: one statement, then the live figures as a table. */}
        <section className="grid items-center gap-10 pt-10 sm:pt-16 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <p className="eyebrow">{t("landing.eyebrow")}</p>
            <h1 className="mt-4 max-w-3xl text-display-md text-ink-900 sm:text-display-lg">{t("landing.hero.title")}</h1>
            <p className="mt-5 max-w-reading text-lg leading-relaxed text-muted">{t("landing.hero.body")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className={buttonClass("primary", "lg")}>{t("landing.hero.cta")}</Link>
              <Link href="/login" className={buttonClass("secondary", "lg")}>{t("landing.hero.have")}</Link>
            </div>
          </div>
          <figure className="min-w-0">
            <SemesterTableScene label={t("landing.scene.aria")} />
            <figcaption className="mt-2 flex items-center gap-3 text-sm text-muted">
              <span aria-hidden="true" className="h-px flex-1 bg-line" />
              {t("landing.scene.caption")}
              <span aria-hidden="true" className="h-px flex-1 bg-line" />
            </figcaption>
          </figure>
        </section>

        <section id="numbers" aria-labelledby="numbers-h" className="mt-section scroll-mt-24">
          <h2 id="numbers-h" className="font-display text-2xl font-semibold text-ink-900">{t("landing.numbers.title")}</h2>
          <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-8 border-t border-ink-900 pt-6 lg:grid-cols-4">
            {statCards.map((c) => (
              <div key={c.key}>
                <dd className="font-display text-5xl font-semibold leading-none tabular-nums text-ink-900">{c.value === null ? "—" : <CountUp value={c.value} />}</dd>
                <dt className="mt-2 text-[15px] font-semibold text-ink-900">{t(c.label)}</dt>
                <dd className="mt-0.5 text-sm leading-relaxed text-muted">{t(c.hint)}</dd>
                {c.value !== null && <dd className="mt-3"><CountTicks value={c.value} label={`${t(c.label)} ${c.value}`} /></dd>}
              </div>
            ))}
          </dl>
          {statsFailed && <p role="status" className="mt-4 text-sm text-brass-700">{t("landing.numbers.failed")}</p>}
        </section>

        {/* What each person gets, as three prose columns. */}
        <section aria-labelledby="roles-h" className="mt-section">
          <h2 id="roles-h" className="border-b border-line pb-3 font-display text-2xl font-semibold text-ink-900">{t("landing.roles.title")}</h2>
          <div className="grid gap-x-10 gap-y-8 pt-6 md:grid-cols-3">
            {roleCards.map((c) => (
              <article key={c.key}>
                <h3 className="font-display text-2xl font-semibold text-ink-900">{t(c.title)}</h3>
                <ol className="relative mt-5 space-y-4 before:absolute before:bottom-3 before:start-[17px] before:top-3 before:w-px before:bg-line">
                  {c.steps.map(({ label, Icon }) => (
                    <li key={label} className="relative flex items-center gap-3 text-[15px] font-medium text-ink-800">
                      <span className="z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-line bg-surface text-pine-800"><Icon className="h-[18px] w-[18px]" /></span>{t(label)}
                    </li>
                  ))}
                </ol>
                <p className="mt-4 leading-relaxed text-muted">{t(c.body)}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Club discovery: directory entries. */}
        <section id="clubs" aria-labelledby="clubs-h" className="mt-section scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
            <h2 id="clubs-h" className="font-display text-2xl font-semibold text-ink-900">{t("landing.clubs.title")}</h2>
            <Link href="/signup" className="text-[15px] font-semibold text-pine-800 underline-offset-4 hover:underline">{t("landing.clubs.signupLink")}</Link>
          </div>
          {stats && stats.featuredClubs.length === 0 ? (
            <p className="py-10 text-center text-muted">{t("landing.clubs.empty")}</p>
          ) : (
            <ul className="grid gap-x-10 gap-y-8 pt-6 sm:grid-cols-2 lg:grid-cols-3">
              {(stats?.featuredClubs ?? []).map((c) => (
                <li key={c.id} className="border-t-2 border-ink-900 pt-4">
                  <div className="flex items-start gap-3">
                    <ClubIdentityMark name={c.name} />
                    <h3 className="min-w-0 font-display text-2xl font-semibold leading-snug text-ink-900" dir="auto">{c.name}</h3>
                  </div>
                  {c.category && <p className="mt-2 flex items-center gap-2 text-sm text-muted"><CategoryMotif seed={c.category} className="h-5 w-10" /><span dir="auto">{c.category}</span></p>}
                  <p className="mt-2 line-clamp-3 leading-relaxed text-muted" dir="auto">{c.description || t("landing.clubs.fallbackDesc")}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Events: a schedule, date first. */}
        <section id="events" aria-labelledby="events-h" className="mt-section scroll-mt-24">
          <h2 id="events-h" className="border-b border-line pb-3 font-display text-2xl font-semibold text-ink-900">{t("landing.events.title")}</h2>
          {stats && stats.upcomingEvents.length === 0 ? (
            <p className="py-10 text-center text-muted">{t("landing.events.empty")}</p>
          ) : (
            <ul className="divide-y divide-line">
              {(stats?.upcomingEvents ?? []).map((e) => {
                const dm = dayMonth(e.startsAt);
                return (
                  <li key={e.id} className="flex items-baseline gap-5 py-4 sm:gap-8">
                    <p className="w-16 shrink-0 border-s-2 border-brass-700 ps-3 text-[15px] text-muted">
                      <span className="block font-display text-3xl font-semibold leading-none tabular-nums text-ink-900">{dm.day}</span>
                      <span className="mt-1 block">{dm.month}</span>
                    </p>
                    <div className="min-w-0">
                      <p className="break-words font-semibold text-ink-900" dir="auto">{e.title}</p>
                      <p className="mt-0.5 break-words text-sm text-muted" dir="auto">
                        {e.clubName ? t("landing.events.at", { club: e.clubName, time: time(e.startsAt) }) : time(e.startsAt)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Closing call to action, set as a statement. */}
        <section className="mt-section border-t-2 border-ink-900 pt-10">
          <h2 className="max-w-2xl text-display-sm text-ink-900 sm:text-display-md">{t("landing.cta.title")}</h2>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/signup" className={buttonClass("primary", "lg")}>{t("landing.cta.create")}</Link>
            <Link href="/login" className={buttonClass("secondary", "lg")}>{t("common.login")}</Link>
          </div>
        </section>
      </main>
    </div>
  );
}
