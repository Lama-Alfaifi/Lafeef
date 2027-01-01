"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PublicStats } from "@/app/api/public/stats/route";
import { SupportButton } from "@/components/features/SupportButton";
import { buttonClass } from "@/components/ui/Button";
import { ArrowIcon, CalendarIcon, ChartIcon, FlagIcon, SparkIcon, TrophyIcon, UsersIcon } from "@/components/ui/Icon";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { Logo } from "@/components/ui/Logo";
import { useAuth } from "@/lib/auth/AuthProvider";
import { FullPageSpinner } from "@/lib/auth/RoleGuard";
import { intlLocale, type MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { accentFor, type AccentName } from "@/utils/accent";
import { ROLE_HOME } from "@/utils/constants";
import { cn } from "@/utils/format";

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

  const statCards: { key: string; label: MessageKey; hint: MessageKey; value: number | null; accent: AccentName; icon: React.ReactNode }[] = [
    { key: "students", label: "landing.stat.students", hint: "landing.hint.students", value: n((s) => s.students), accent: "violet", icon: <UsersIcon /> },
    { key: "clubs", label: "landing.stat.clubs", hint: "landing.hint.clubs", value: n((s) => s.clubs), accent: "coral", icon: <FlagIcon /> },
    { key: "events", label: "landing.stat.events", hint: "landing.hint.events", value: n((s) => s.events), accent: "sun", icon: <CalendarIcon /> },
    { key: "improvements", label: "landing.stat.improvements", hint: "landing.hint.improvements", value: n((s) => s.improvements), accent: "mint", icon: <TrophyIcon /> },
  ];

  const roleCards: { key: string; title: MessageKey; body: MessageKey; accent: AccentName; icon: React.ReactNode }[] = [
    { key: "student", title: "landing.roles.student.title", body: "landing.roles.student.body", accent: "peach", icon: <UsersIcon /> },
    { key: "president", title: "landing.roles.president.title", body: "landing.roles.president.body", accent: "sky", icon: <ChartIcon /> },
    { key: "admin", title: "landing.roles.admin.title", body: "landing.roles.admin.body", accent: "blush", icon: <SparkIcon /> },
  ];

  return (
    <div className="min-h-screen overflow-x-clip">
      <a href="#main" className="skip-link">{t("common.skip")}</a>

      <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <Link href="/" aria-label={t("common.homeAria")} className="rounded-control"><Logo /></Link>
          <nav aria-label={t("landing.sections")} className="hidden items-center gap-1 text-sm font-semibold text-muted md:flex">
            <a href="#numbers" className="rounded-control px-3 py-2 underline-offset-4 hover:bg-faint hover:text-ink-900">{t("landing.nav.numbers")}</a>
            <a href="#clubs" className="rounded-control px-3 py-2 underline-offset-4 hover:bg-faint hover:text-ink-900">{t("nav.clubs")}</a>
            <a href="#events" className="rounded-control px-3 py-2 underline-offset-4 hover:bg-faint hover:text-ink-900">{t("nav.events")}</a>
          </nav>
          <div className="flex items-center gap-2">
            <LanguageToggle />
            <SupportButton compact />
            <Link href="/login" className={buttonClass("secondary", "md", "hidden sm:inline-flex")}>{t("common.login")}</Link>
            <Link href="/signup" className={buttonClass("primary", "md")}>{t("common.signup")}</Link>
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-7xl px-4 pb-20 focus:outline-none sm:px-8">
        {/* Hero: editorial split — statement beside a dark arch index of live numbers. */}
        <section className="grid items-stretch gap-8 pt-10 sm:pt-14 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
          <div className="animate-rise self-center">
            <p className="eyebrow">{t("landing.eyebrow")}</p>
            <h1 className="mt-4 max-w-xl text-display-md text-ink-900 sm:text-display-lg lg:text-display-xl">{t("landing.hero.title")}</h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-muted sm:text-lg">{t("landing.hero.body")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className={buttonClass("primary", "lg")}>{t("landing.hero.cta")} <ArrowIcon className="h-4 w-4 rtl:rotate-180" /></Link>
              <Link href="/login" className={buttonClass("secondary", "lg")}>{t("landing.hero.have")}</Link>
            </div>
          </div>
          <div className="relative overflow-hidden rounded-arch bg-pine-900 p-6 text-canvas shadow-pop sm:p-8">
            <span aria-hidden="true" className="absolute -end-16 -top-10 h-72 w-52 rounded-t-full border border-brass-400/40" />
            <span aria-hidden="true" className="absolute -end-8 -top-2 h-72 w-36 rounded-t-full border border-brass-400/25" />
            <p className="relative text-eyebrow uppercase text-brass-200">{t("landing.numbers.title")}</p>
            <dl className="relative mt-4">
              {statCards.map((c, i) => (
                <div key={c.key} className="flex items-baseline justify-between gap-4 border-t border-pine-700 py-4 last:border-b">
                  <dt className="flex items-center gap-3 text-sm font-medium text-pine-100">
                    <span aria-hidden="true" className="text-xs font-bold tabular-nums text-brass-200">{String(i + 1).padStart(2, "0")}</span>
                    {t(c.label)}
                  </dt>
                  <dd className="font-display text-3xl font-bold tabular-nums">{c.value === null ? "—" : <CountUp value={c.value} />}</dd>
                </div>
              ))}
            </dl>
            {statsFailed && <p role="status" className="relative mt-4 text-sm text-brass-200">{t("landing.numbers.failed")}</p>}
          </div>
        </section>

        {/* Numbers with hints, as ruled ledger entries. */}
        <section id="numbers" aria-labelledby="numbers-h" className="mt-section scroll-mt-24">
          <div className="ledger-rule pb-3">
            <h2 id="numbers-h" className="text-display-sm text-ink-900">{t("landing.numbers.title")}</h2>
          </div>
          <ul className="grid grid-cols-2 lg:grid-cols-4">
            {statCards.map((c) => (
              <li key={c.key} className="border-b border-line px-1 py-5 pe-4 lg:border-b-0 lg:border-s lg:px-5 lg:first:border-s-0 lg:first:ps-1">
                <span className="flex h-10 w-10 items-center justify-center rounded-t-full rounded-b-control border border-line bg-brass-100 text-brass-700">{c.icon}</span>
                <p className="mt-3 font-display text-4xl font-bold tabular-nums text-ink-900">{c.value === null ? "—" : <CountUp value={c.value} />}</p>
                <p className="mt-1 text-sm font-bold text-ink-900">{t(c.label)}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{t(c.hint)}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* What each person gets: numbered columns. */}
        <section aria-labelledby="roles-h" className="mt-section">
          <div className="ledger-rule pb-3">
            <h2 id="roles-h" className="text-display-sm text-ink-900">{t("landing.roles.title")}</h2>
          </div>
          <div className="grid md:grid-cols-3">
            {roleCards.map((c, i) => (
              <article key={c.key} className="border-b border-line py-6 pe-6 md:border-b-0 md:border-s md:px-6 md:first:border-s-0 md:first:ps-0">
                <p aria-hidden="true" className="font-display text-sm font-bold tabular-nums text-brass-700">{String(i + 1).padStart(2, "0")}</p>
                <span className="mt-3 flex h-11 w-11 items-center justify-center rounded-t-full rounded-b-control border border-line bg-pine-100 text-pine-700">{c.icon}</span>
                <h3 className="mt-4 text-xl font-bold text-ink-900">{t(c.title)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{t(c.body)}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Club discovery: arch-topped cards. */}
        <section id="clubs" aria-labelledby="clubs-h" className="mt-section scroll-mt-24">
          <div className="ledger-rule flex flex-wrap items-end justify-between gap-3 pb-3">
            <h2 id="clubs-h" className="text-display-sm text-ink-900">{t("landing.clubs.title")}</h2>
            <Link href="/signup" className="text-sm font-bold text-pine-700 underline-offset-4 hover:underline">{t("landing.clubs.signupLink")}</Link>
          </div>
          {stats && stats.featuredClubs.length === 0 ? (
            <p className="mt-6 rounded-card border border-dashed border-line bg-surface/70 p-8 text-center text-muted">{t("landing.clubs.empty")}</p>
          ) : (
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(stats?.featuredClubs ?? []).map((c) => {
                const a = accentFor(c.name);
                return (
                  <li key={c.id} className="lift overflow-hidden rounded-arch border border-line bg-surface shadow-card">
                    <div className={cn("relative flex h-24 items-end p-4", a.softBg)}>
                      <span aria-hidden="true" className={cn("absolute end-6 top-0 h-20 w-14 rounded-b-full border border-current opacity-30", a.text)} />
                      {c.category && <span dir="auto" className="relative rounded-full border border-line bg-surface px-3 py-1 text-xs font-bold text-ink-900">{c.category}</span>}
                    </div>
                    <div className="p-5">
                      <h3 className="text-lg font-bold text-ink-900" dir="auto">{c.name}</h3>
                      <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-muted" dir="auto">{c.description || t("landing.clubs.fallbackDesc")}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Events: schedule ledger rows. */}
        <section id="events" aria-labelledby="events-h" className="mt-section scroll-mt-24">
          <div className="ledger-rule pb-3">
            <h2 id="events-h" className="text-display-sm text-ink-900">{t("landing.events.title")}</h2>
          </div>
          {stats && stats.upcomingEvents.length === 0 ? (
            <p className="mt-6 rounded-card border border-dashed border-line bg-surface/70 p-8 text-center text-muted">{t("landing.events.empty")}</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {(stats?.upcomingEvents ?? []).map((e) => {
                const dm = dayMonth(e.startsAt);
                return (
                  <li key={e.id} className="flex items-center gap-4 py-4 sm:gap-6">
                    <div className="flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-t-full rounded-b-control border border-line bg-surface text-center shadow-card">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-brass-700">{dm.month}</span>
                      <span className="font-display text-2xl font-bold leading-none tabular-nums text-ink-900">{dm.day}</span>
                    </div>
                    <div className="min-w-0">
                      <p className="break-words font-bold text-ink-900" dir="auto">{e.title}</p>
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

        {/* Closing call to action. */}
        <section className="relative mt-section overflow-hidden rounded-arch bg-pine-900 px-6 py-12 text-center text-canvas shadow-pop sm:px-12">
          <span aria-hidden="true" className="absolute -start-10 -top-16 h-64 w-44 rounded-t-full border border-brass-400/40" />
          <span aria-hidden="true" className="absolute -end-10 -top-16 h-64 w-44 rounded-t-full border border-brass-400/40" />
          <div className="relative">
            <h2 className="mx-auto max-w-lg text-display-sm sm:text-display-md">{t("landing.cta.title")}</h2>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link href="/signup" className={buttonClass("secondary", "lg")}>{t("landing.cta.create")}</Link>
              <Link href="/login" className={buttonClass("ink", "lg", "ring-1 ring-brass-400/60")}>{t("common.login")}</Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
