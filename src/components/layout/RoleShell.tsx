"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Dropdown, type DropdownItem } from "@/components/ui/Dropdown";
import { SupportButton } from "@/components/features/SupportButton";
import { BellIcon, ChartIcon, CalendarIcon, ClipboardIcon, CompassIcon, FileIcon, FlagIcon, HomeIcon, InboxIcon, ListIcon, MenuIcon, SettingsIcon, SparkIcon, TagIcon, TrophyIcon, UserIcon, UsersIcon, XIcon } from "@/components/ui/Icon";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { Logo } from "@/components/ui/Logo";
import { ACCENTS, type AccentName } from "@/utils/accent";
import { RoleGuard } from "@/lib/auth/RoleGuard";
import { useAuth } from "@/lib/auth/AuthProvider";
import type { MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { NAV_LABEL_KEYS } from "@/lib/i18n/navLabels";
import { subscribeNotifications } from "@/services/notifications";
import { cn } from "@/utils/format";
import type { Role } from "@/types";
import { breadcrumbsFor, isNavActive, NAV } from "./nav";

/** Every destination keeps one colour and icon in every role, so the menu is colourful and learnable. */
const NAV_STYLE: Record<string, { icon: (p: { className?: string }) => React.JSX.Element; accent: AccentName }> = {
  Home: { icon: HomeIcon, accent: "violet" },
  Dashboard: { icon: HomeIcon, accent: "violet" },
  "Explore Clubs": { icon: CompassIcon, accent: "sun" },
  "My Clubs": { icon: FlagIcon, accent: "mint" },
  Clubs: { icon: FlagIcon, accent: "mint" },
  Events: { icon: CalendarIcon, accent: "coral" },
  "Weekly Assessment": { icon: ClipboardIcon, accent: "sky" },
  "Weekly Assessments": { icon: ClipboardIcon, accent: "sky" },
  "My Activity": { icon: TrophyIcon, accent: "peach" },
  Activities: { icon: TrophyIcon, accent: "peach" },
  Members: { icon: UsersIcon, accent: "mint" },
  Users: { icon: UsersIcon, accent: "blush" },
  "Membership Requests": { icon: InboxIcon, accent: "sun" },
  Analytics: { icon: ChartIcon, accent: "sky" },
  "AI Insights": { icon: SparkIcon, accent: "violet" },
  Recommendations: { icon: FlagIcon, accent: "mint" },
  "Club Settings": { icon: SettingsIcon, accent: "peach" },
  Settings: { icon: SettingsIcon, accent: "peach" },
  Categories: { icon: TagIcon, accent: "blush" },
  Reports: { icon: FileIcon, accent: "sky" },
  Notifications: { icon: BellIcon, accent: "sun" },
  Profile: { icon: UserIcon, accent: "blush" },
  News: { icon: FileIcon, accent: "peach" },
  Announcements: { icon: FileIcon, accent: "peach" },
};

const ROLE_KEY: Record<Role, MessageKey> = {
  student: "role.student",
  president: "role.president",
  admin: "role.admin",
};

function Shell({ role, children }: { role: Role; children: React.ReactNode }) {
  const { user, profile, signOut } = useAuth();
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const items = NAV[role];
  const notifHref = items.find((i) => i.label === "Notifications")?.href ?? items[0]!.href;
  const profileHref = items.find((i) => i.label === "Profile")?.href;
  const roleLabel = t(ROLE_KEY[role]);
  const navLabel = (label: string) => {
    const key = NAV_LABEL_KEYS[label];
    return key ? t(key) : label;
  };
  const crumbs = breadcrumbsFor(role, pathname).map((c) => ({ ...c, label: navLabel(c.label) }));

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!user) return;
    return subscribeNotifications(user.uid, (n) => setUnread(n.filter((x) => !x.read).length), () => setUnread(0));
  }, [user]);

  // Mobile drawer: Escape closes, page behind does not scroll, focus moves in and returns to the menu button.
  useEffect(() => {
    if (!open) return;
    const button = menuButtonRef.current;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
      button?.focus();
    };
  }, [open]);

  async function logOut() {
    try {
      await signOut();
    } finally {
      router.replace("/login");
    }
  }

  const menu: DropdownItem[] = [
    ...(profileHref ? [{ label: t("shell.myProfile"), href: profileHref }] : []),
    { label: t("nav.notifications"), href: notifHref },
    { label: t("common.logout"), onSelect: logOut, danger: true },
  ];

  const nav = (
    <nav className="flex flex-col gap-1 p-3" aria-label={t("shell.mainNav")}>
      {items.map((i) => {
        const active = isNavActive(i.href, pathname);
        const style = NAV_STYLE[i.label] ?? { icon: ListIcon, accent: "violet" as AccentName };
        const a = ACCENTS[style.accent];
        const Icon = style.icon;
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-2xl px-2.5 py-2 text-sm font-semibold transition duration-200",
              active ? cn(a.softBg, a.text, "shadow-card") : "text-ink-700 hover:bg-white hover:shadow-card",
            )}
          >
            <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition duration-200 group-hover:scale-110", active ? "bg-white" : a.softBg, a.text)}>
              <Icon className="h-[18px] w-[18px]" />
            </span>
            <span className="flex-1">{navLabel(i.label)}</span>
            {i.label === "Notifications" && unread > 0 && (
              <span className="rounded-full bg-coral-600 px-2 py-0.5 text-xs font-bold text-white" aria-label={t("shell.unread", { n: unread })}>{unread > 99 ? "99+" : unread}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-brand-700 focus:shadow-pop">
        {t("common.skip")}
      </a>

      <aside className="hidden w-72 shrink-0 p-4 lg:block">
        <div className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto rounded-3xl border-2 border-white bg-white/80 shadow-card backdrop-blur">
          <div className="px-5 pb-2 pt-5">
            <Link href="/" aria-label={t("common.homeAria")}><Logo /></Link>
            <p className="mt-3 inline-block rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand-700">{roleLabel}</p>
          </div>
          {nav}
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-ink-900/40" onClick={() => setOpen(false)} aria-hidden="true" />
          <aside role="dialog" aria-modal="true" aria-label={t("shell.navDialog")} className="relative h-full w-80 max-w-[88vw] animate-slide-up overflow-y-auto rounded-e-3xl bg-cream-100 shadow-pop">
            <div className="flex items-center justify-between px-5 pb-1 pt-5">
              <div>
                <Logo />
                <p className="mt-2 inline-block rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand-700">{roleLabel}</p>
              </div>
              <button ref={closeRef} className="rounded-full bg-white p-2 text-ink-700 shadow-card hover:bg-brand-50" onClick={() => setOpen(false)} aria-label={t("shell.closeMenu")}><XIcon /></button>
            </div>
            {nav}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 px-4 py-3 backdrop-blur-md sm:px-6">
          <button ref={menuButtonRef} className="rounded-full bg-white p-2.5 text-ink-700 shadow-card transition hover:bg-brand-50 lg:hidden" onClick={() => setOpen(true)} aria-label={t("shell.openMenu")} aria-expanded={open}><MenuIcon /></button>
          <Link href="/" className="lg:hidden" aria-label={t("common.homeAria")}><Logo showArabic={false} /></Link>
          <div className="ms-auto flex items-center gap-2">
            <LanguageToggle />
            <SupportButton compact />
            <Link href={notifHref} className="relative rounded-full bg-sun-100 p-2.5 text-sun-700 transition hover:bg-sun-200" aria-label={unread ? t("shell.notificationsAriaUnread", { n: unread }) : t("shell.notificationsAria")}>
              <BellIcon />
              {unread > 0 && <span aria-hidden="true" className="absolute -end-0.5 -top-0.5 rounded-full bg-coral-600 px-1.5 text-[10px] font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
            </Link>
            <Dropdown
              label={t("shell.accountMenu")}
              items={menu}
              trigger={
                <>
                  <Avatar name={profile?.name ?? "?"} src={profile?.photoURL} size="sm" />
                  <span className="hidden text-start sm:block">
                    <span className="block max-w-40 truncate text-sm font-semibold text-ink-900">{profile?.name}</span>
                    <span className="block text-xs text-ink-700">{roleLabel}</span>
                  </span>
                </>
              }
            />
          </div>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 focus:outline-none sm:px-6">
          {crumbs.length > 0 && <Breadcrumbs items={crumbs} />}
          {children}
        </main>
      </div>
    </div>
  );
}

export function RoleShell({ role, children }: { role: Role; children: React.ReactNode }) {
  return (
    <RoleGuard allow={[role]}>
      <Shell role={role}>{children}</Shell>
    </RoleGuard>
  );
}