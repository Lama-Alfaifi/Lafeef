"use client";

import Link from "next/link";
import { CheckIcon } from "@/components/ui/Icon";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { Logo } from "@/components/ui/Logo";
import { useI18n } from "@/lib/i18n/I18nProvider";

export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  const { t } = useI18n();
  const points = [t("authcard.point1"), t("authcard.point2"), t("authcard.point3")];
  const tones = ["bg-sun-100 text-sun-700", "bg-mint-100 text-mint-700", "bg-coral-100 text-coral-700", "bg-sky-100 text-sky-700"] as const;
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-brand-500 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <span aria-hidden="true" className="absolute -end-20 -top-20 h-80 w-80 rounded-full bg-brand-400/70" />
        <span aria-hidden="true" className="absolute -bottom-24 -start-16 h-72 w-72 rounded-full bg-brand-600/60" />
        <span aria-hidden="true" className="absolute end-24 top-1/2 h-6 w-6 rounded-full bg-sun-400" />
        <span aria-hidden="true" className="absolute start-1/3 top-24 h-4 w-4 rounded-full bg-coral-400" />
        <Link href="/" aria-label={t("common.homeAria")} className="relative"><Logo tone="light" /></Link>
        <div className="relative">
          <h2 className="max-w-md font-display text-4xl font-black leading-tight">{t("authcard.headline")}</h2>
          <ul className="mt-8 space-y-3">
            {points.map((p, i) => (
              <li key={i} className={`flex w-fit max-w-md items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-semibold shadow-pop ${tones[i % tones.length]}`}>
                <CheckIcon className="h-5 w-5 rounded-full bg-white p-1" />{p}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-brand-100">{t("authcard.anon")}</p>
      </aside>
      <main id="main" className="relative flex items-center justify-center px-4 py-10">
        <div className="absolute end-4 top-4"><LanguageToggle /></div>
        <div className="w-full max-w-md rounded-3xl border-2 border-white bg-white/85 p-6 shadow-card backdrop-blur sm:p-8">
          <Link href="/" aria-label={t("common.homeAria")} className="inline-block lg:hidden"><Logo /></Link>
          <h1 className="mt-4 font-display text-3xl font-black text-ink-900 lg:mt-0">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-ink-700">{subtitle}</p>}
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-ink-700">{footer}</div>}
        </div>
      </main>
    </div>
  );
}