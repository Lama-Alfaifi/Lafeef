"use client";

import Link from "next/link";
import { CheckIcon } from "@/components/ui/Icon";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { Logo } from "@/components/ui/Logo";
import { useI18n } from "@/lib/i18n/I18nProvider";

/**
 * Auth layout: dark pine ledger panel (desktop) + centred form card.
 * The privacy line is part of the layout so every auth screen carries it.
 */
export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  const { t } = useI18n();
  const points = [t("authcard.point1"), t("authcard.point2"), t("authcard.point3")];
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden overflow-hidden bg-pine-900 p-12 text-canvas lg:flex lg:flex-col lg:justify-between">
        <span aria-hidden="true" className="absolute -end-24 top-16 h-96 w-72 rounded-t-full border border-brass-400/40" />
        <span aria-hidden="true" className="absolute -end-16 top-24 h-96 w-56 rounded-t-full border border-brass-400/25" />
        <Link href="/" aria-label={t("common.homeAria")} className="relative inline-block w-fit rounded-control"><Logo tone="light" /></Link>
        <div className="relative max-w-md">
          <p className="text-eyebrow uppercase text-brass-200">{t("authcard.eyebrow")}</p>
          <h2 className="mt-3 text-display-md">{t("authcard.headline")}</h2>
          <ul className="mt-8 space-y-0">
            {points.map((p, i) => (
              <li key={i} className="flex items-center gap-3 border-t border-pine-700 py-3.5 text-sm font-medium last:border-b">
                <span aria-hidden="true" className="text-xs font-bold tabular-nums text-brass-200">{String(i + 1).padStart(2, "0")}</span>
                <CheckIcon className="h-4 w-4 shrink-0 text-brass-200" />{p}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative max-w-md text-xs leading-relaxed text-pine-100">{t("authcard.anon")}</p>
      </aside>
      <main id="main" className="relative flex items-center justify-center px-4 py-10">
        <div className="absolute end-4 top-4"><LanguageToggle /></div>
        <div className="w-full max-w-md animate-rise rounded-arch border border-line bg-surface p-6 shadow-card sm:p-8">
          <Link href="/" aria-label={t("common.homeAria")} className="inline-block rounded-control lg:hidden"><Logo /></Link>
          <h1 className="mt-5 text-display-sm text-ink-900 lg:mt-0">{title}</h1>
          {subtitle && <p dir="auto" className="mt-1.5 text-sm leading-relaxed text-muted">{subtitle}</p>}
          <div className="ledger-rule mt-5 pt-5">{children}</div>
          {footer && <div className="mt-6 border-t border-line pt-4 text-center text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
