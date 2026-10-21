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
import { ACCENTS, accentFor, type AccentName } from "@/utils/accent";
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

function Sticker({ label, value, accent, className, icon }: { label: string; value: number | null; accent: AccentName; className?: string; icon: React.ReactNode }) {
  const a = ACCENTS[accent];
  return (
    <div className={cn("sticker flex items-center gap-3 px-4 py-3", a.softBg, className)}>
      <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl bg-white", a.text)}>{icon}</span>
      <div>
        <p className="font-display text-2xl font-black leading-none text-ink-900">{value === null ? "—" : <CountUp value={value} />}</p>
        <p className={cn("mt-1 text-xs font-bold", a.text)}>{label}</p>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const { user, profile, loading } = useAuth();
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
    if (!loading && user && profile) router.replace(ROLE_HOME[profile.role]);
  }, [loading, user, profile, router]);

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

  if (loading || user) return <FullPageSpinner />;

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

      <header className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <Link href="/" aria-label={t("common.homeAria")}><Logo /></Link>
        <nav aria-label={t("landing.sections")} className="hidden items-center gap-1 text-sm font-semibold text-ink-700 md:flex">
          <a href="#numbers" className="rounded-full px-4 py-2 transition hover:bg-white">{t("landing.nav.numbers")}</a>
          <a href="#clubs" className="rounded-full px-4 py-2 transition hover:bg-white">{t("nav.clubs")}</a>
          <a href="#events" className="rounded-full px-4 py-2 transition hover:bg-white">{t("nav.events")}</a>
        </nav>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <SupportButton compact />
          <Link href="/login" className={buttonClass("secondary", "md", "hidden sm:inline-flex")}>{t("common.login")}</Link>
          <Link href="/signup" className={buttonClass("ink", "md", "shadow-pill")}>{t("common.signup")}</Link>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-7xl px-4 pb-20 focus:outline-none sm:px-8">
        {/* Hero: the SkillSet banner, in periwinkle-violet, with stickers breaking out of its edges. */}
        <section className="relative mt-4 overflow-visible">
          <div className="relative overflow-hidden rounded-3xl bg-brand-500 px-6 py-12 text-white shadow-glow sm:px-12 sm:py-16 lg:px-16 lg:py-20">
            <span aria-hidden="true" className="absolute -end-16 -top-24 h-72 w-72 rounded-full bg-brand-400/70" />
            <span aria-hidden="true" className="absolute -bottom-28 end-40 h-64 w-64 rounded-full bg-brand-600/60" />
            <span aria-hidden="true" className="absolute bottom-10 start-[46%] hidden h-5 w-5 rounded-full bg-sun-400 sm:block" />
            <span aria-hidden="true" className="absolute end-1/3 top-12 hidden h-3 w-3 rounded-full bg-coral-400 sm:block" />
            <div className="relative max-w-xl">
              <h1 className="font-display text-4xl font-black leading-[1.15] sm:text-5xl lg:text-6xl">{t("landing.hero.title")}</h1>
              <p className="mt-5 max-w-md text-base text-brand-50 sm:text-lg">{t("landing.hero.body")}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/signup" className={buttonClass("ink", "lg", "shadow-pill")}>{t("landing.hero.cta")} <ArrowIcon className="h-4 w-4 rtl:rotate-180" /></Link>
                <Link href="/login" className={buttonClass("secondary", "lg", "!ring-0")}>{t("landing.hero.have")}</Link>
              </div>
            </div>
          </div>

          <div className="pointer-events-none hidden lg:block">
            <Sticker label={t("landing.sticker.students")} value={n((s) => s.students)} accent="sun" icon={<UsersIcon />} className="pointer-events-auto absolute -top-6 end-24 animate-bob [--r:-4deg]" />
            <Sticker label={t("landing.stat.clubs")} value={n((s) => s.clubs)} accent="coral" icon={<FlagIcon />} className="pointer-events-auto absolute end-8 top-40 animate-bob [--r:3deg] [animation-delay:-2s]" />
            <Sticker label={t("landing.stat.improvements")} value={n((s) => s.improvements)} accent="mint" icon={<TrophyIcon />} className="pointer-events-auto absolute -bottom-8 end-56 animate-bob [--r:-2deg] [animation-delay:-4s]" />
          </div>
        </section>

        {/* Numbers: real counts from the database, never invented. */}
        <section id="numbers" aria-labelledby="numbers-h" className="mt-16 scroll-mt-6">
          <h2 id="numbers-h" className="font-display text-2xl font-black sm:text-3xl">{t("landing.numbers.title")}</h2>
          {statsFailed && <p role="status" className="mt-2 text-sm text-coral-700">{t("landing.numbers.failed")}</p>}
          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {statCards.map((c) => {
              const a = ACCENTS[c.accent];
              return (
                <div key={c.key} className={cn("lift relative overflow-hidden rounded-3xl border-2 border-white p-5 shadow-card sm:p-6", a.softBg)}>
                  <span aria-hidden="true" className="absolute -end-8 -top-8 h-28 w-28 rounded-full bg-white/50" />
                  <span className={cn("relative flex h-11 w-11 items-center justify-center rounded-2xl bg-white", a.text)}>{c.icon}</span>
                  <p className="relative mt-4 font-display text-4xl font-black text-ink-900">{c.value === null ? "—" : <CountUp value={c.value} />}</p>
                  <p className={cn("relative mt-1 text-sm font-bold", a.text)}>{t(c.label)}</p>
                  <p className="relative mt-0.5 text-xs text-ink-700">{t(c.hint)}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* What each person gets. */}
        <section aria-labelledby="roles-h" className="mt-16">
          <h2 id="roles-h" className="font-display text-2xl font-black sm:text-3xl">{t("landing.roles.title")}</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {roleCards.map((c, i) => {
              const a = ACCENTS[c.accent];
              return (
                <article key={c.key} className={cn("lift rounded-3xl border-2 border-white p-6 shadow-card", a.softBg, i === 1 && "md:translate-y-4")}>
                  <span className={cn("flex h-12 w-12 items-center justify-center rounded-2xl bg-white", a.text)}>{c.icon}</span>
                  <h3 className="mt-4 font-display text-xl font-black text-ink-900">{t(c.title)}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-800">{t(c.body)}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Club discovery: course-card style, each club in its own colour. */}
        <section id="clubs" aria-labelledby="clubs-h" className="mt-24 scroll-mt-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="clubs-h" className="font-display text-2xl font-black sm:text-3xl">{t("landing.clubs.title")}</h2>
            <Link href="/signup" className="text-sm font-bold text-brand-700 hover:underline">{t("landing.clubs.signupLink")}</Link>
          </div>
          {stats && stats.featuredClubs.length === 0 ? (
            <p className="mt-6 rounded-3xl bg-white/70 p-8 text-center text-ink-700">{t("landing.clubs.empty")}</p>
          ) : (
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(stats?.featuredClubs ?? []).map((c) => {
                const a = accentFor(c.name);
                return (
                  <li key={c.id} className="lift overflow-hidden rounded-3xl border-2 border-white bg-white shadow-card">
                    <div className={cn("relative flex h-28 items-end p-4", a.solidBg)}>
                      <span aria-hidden="true" className="absolute -end-6 -top-6 h-24 w-24 rounded-full bg-white/25" />
                      <span aria-hidden="true" className="absolute bottom-3 end-10 h-8 w-8 rounded-full bg-white/30" />
                      {c.category && <span className="relative rounded-full bg-white px-3 py-1 text-xs font-bold text-ink-900">{c.category}</span>}
                    </div>
                    <div className="p-5">
                      <h3 className="font-display text-lg font-black text-ink-900" dir="auto">{c.name}</h3>
                      <p className="mt-1 line-clamp-3 text-sm text-ink-700" dir="auto">{c.description || t("landing.clubs.fallbackDesc")}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Events: schedule chips. */}
        <section id="events" aria-labelledby="events-h" className="mt-20 scroll-mt-6">
          <h2 id="events-h" className="font-display text-2xl font-black sm:text-3xl">{t("landing.events.title")}</h2>
          {stats && stats.upcomingEvents.length === 0 ? (
            <p className="mt-6 rounded-3xl bg-white/70 p-8 text-center text-ink-700">{t("landing.events.empty")}</p>
          ) : (
            <ul className="mt-6 grid gap-3 md:grid-cols-2">
              {(stats?.upcomingEvents ?? []).map((e) => {
                const a = accentFor(e.title);
                const dm = dayMonth(e.startsAt);
                return (
                  <li key={e.id} className={cn("lift flex items-center gap-4 rounded-3xl border-2 border-white p-4 shadow-card", a.softBg)}>
                    <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-white text-center">
                      <span className={cn("text-xs font-bold", a.text)}>{dm.month}</span>
                      <span className="font-display text-2xl font-black leading-none text-ink-900">{dm.day}</span>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-display text-base font-black text-ink-900" dir="auto">{e.title}</p>
                      <p className={cn("truncate text-sm font-semibold", a.text)} dir="auto">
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
        <section className="relative mt-24 overflow-hidden rounded-3xl bg-ink-900 px-6 py-12 text-center text-white sm:px-12">
          <span aria-hidden="true" className="absolute -start-10 -top-10 h-40 w-40 rounded-full bg-coral-500/80" />
          <span aria-hidden="true" className="absolute -bottom-12 start-1/4 h-32 w-32 rounded-full bg-sun-400/90" />
          <span aria-hidden="true" className="absolute -end-8 bottom-0 h-44 w-44 rounded-full bg-mint-500/80" />
          <div className="relative">
            <h2 className="mx-auto max-w-lg font-display text-3xl font-black sm:text-4xl">{t("landing.cta.title")}</h2>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link href="/signup" className={buttonClass("secondary", "lg", "!bg-white")}>{t("landing.cta.create")}</Link>
              <Link href="/login" className={buttonClass("primary", "lg")}>{t("common.login")}</Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}