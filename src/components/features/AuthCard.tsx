"use client";

import Link from "next/link";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { Logo } from "@/components/ui/Logo";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { SemesterTableScene } from "@/components/features/SemesterTableScene";
import { CalendarIcon, ClipboardIcon, CompassIcon } from "@/components/ui/Icon";
import { CategoryMotif } from "@/components/features/VisualIndex";

/**
 * Auth layout: a quiet statement column beside the form on wide screens;
 * the form alone, set like a document, on phones. The privacy line is
 * part of the layout so every auth screen carries it.
 */
export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  const { t } = useI18n();
  const points = [{ text: t("authcard.point1"), Icon: CompassIcon }, { text: t("authcard.point2"), Icon: ClipboardIcon }, { text: t("authcard.point3"), Icon: CalendarIcon }];
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1fr_1.1fr]">
      <aside className="hidden border-e border-line bg-surface p-12 lg:flex lg:flex-col lg:justify-between">
        <Link href="/" aria-label={t("common.homeAria")} className="inline-block w-fit rounded-control"><Logo /></Link>
        <div className="max-w-md">
          <p className="eyebrow">{t("authcard.eyebrow")}</p>
          <h2 className="mt-3 text-display-md text-ink-900">{t("authcard.headline")}</h2>
          <SemesterTableScene label={t("landing.scene.aria")} className="mt-8 max-w-md" />
          <ul className="mt-6">
            {points.map(({ text, Icon }) => (
              <li key={text} className="flex items-center gap-3 border-t border-line py-3.5 text-[15px] leading-relaxed text-ink-800 last:border-b"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-line bg-canvas text-pine-800"><Icon className="h-[18px] w-[18px]" /></span>{text}</li>
            ))}
          </ul>
        </div>
        <p className="max-w-md text-sm leading-relaxed text-muted">{t("authcard.anon")}</p>
      </aside>
      <main id="main" className="relative flex items-center justify-center px-4 py-10">
        <div className="absolute end-4 top-4"><LanguageToggle /></div>
        <div className="w-full max-w-md animate-rise">
          <div className="flex items-center justify-between gap-4 lg:hidden"><Link href="/" aria-label={t("common.homeAria")} className="inline-block rounded-control"><Logo /></Link><CategoryMotif seed="lafeef-auth" className="h-8 w-16" /></div>
          <h1 className="mt-6 text-display-sm text-ink-900 lg:mt-0">{title}</h1>
          {subtitle && <p dir="auto" className="mt-2 text-[15px] leading-relaxed text-muted">{subtitle}</p>}
          <div className="mt-6 border-t border-line pt-6">{children}</div>
          {footer && <div className="mt-6 border-t border-line pt-4 text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
