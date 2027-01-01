"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Dropdown, type DropdownItem } from "@/components/ui/Dropdown";
import { SupportButton } from "@/components/features/SupportButton";
import { BellIcon, MenuIcon, XIcon } from "@/components/ui/Icon";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { Logo, LogoMark } from "@/components/ui/Logo";
import { useUnreadCount } from "@/hooks/useUnreadCount";
import { RoleGuard } from "@/lib/auth/RoleGuard";
import { useAuth } from "@/lib/auth/AuthProvider";
import type { MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { NAV_LABEL_KEYS } from "@/lib/i18n/navLabels";
import type { Role } from "@/types";
import { breadcrumbsFor, NAV } from "./nav";
import { MobileTabBar, NavList } from "./NavList";

const ROLE_KEY: Record<Role, MessageKey> = {
  student: "role.student",
  president: "role.president",
  admin: "role.admin",
};

/**
 * App shell: quiet index rail (desktop), drawer + bottom tab bar (mobile),
 * topbar with language/support/notifications/account. Permission and data
 * stay in RoleGuard/useUnreadCount; this component only composes them.
 */
function Shell({ role, children }: { role: Role; children: React.ReactNode }) {
  const { user, profile, signOut } = useAuth();
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const unread = useUnreadCount(user?.uid);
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

  // Mobile drawer: Escape closes, page behind does not scroll, focus moves in and returns.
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

  const railHead = (
    <div className="border-b border-line px-5 pb-5 pt-6">
      <Link href="/" aria-label={t("common.homeAria")} className="inline-block rounded-control">
        <Logo />
      </Link>
      <p className="mt-4 text-sm text-muted">{t("shell.workspace")} · <span className="font-semibold text-ink-900">{roleLabel}</span></p>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      <a href="#main" className="skip-link">{t("common.skip")}</a>

      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 overflow-y-auto border-e border-line bg-surface lg:block">
        {railHead}
        <NavList items={items} pathname={pathname} unread={unread} notificationsHref={notifHref} />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-ink-900/50" onClick={() => setOpen(false)} aria-hidden="true" />
          <aside role="dialog" aria-modal="true" aria-label={t("shell.navDialog")} className="relative h-full w-80 max-w-[88vw] animate-slide-up overflow-y-auto border-e border-line bg-surface">
            <div className="flex items-start justify-between pe-4">
              {railHead}
              <button ref={closeRef} className="mt-5 flex min-h-11 min-w-11 items-center justify-center rounded-control text-muted hover:bg-faint hover:text-ink-900" onClick={() => setOpen(false)} aria-label={t("shell.closeMenu")}><XIcon /></button>
            </div>
            <NavList items={items} pathname={pathname} unread={unread} notificationsHref={notifHref} />
            <div className="border-t border-line px-5 py-4"><SupportButton /></div>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-canvas">
          <div className="mx-auto flex w-full max-w-shell items-center justify-between gap-1.5 px-3 py-2.5 sm:gap-2 sm:px-6">
            <button ref={menuButtonRef} className="flex min-h-11 min-w-11 items-center justify-center rounded-control text-ink-900 hover:bg-faint lg:hidden" onClick={() => setOpen(true)} aria-label={t("shell.openMenu")} aria-expanded={open}><MenuIcon /></button>
            <Link href="/" className="flex min-h-11 min-w-11 items-center justify-center rounded-control lg:hidden" aria-label={t("common.homeAria")}><LogoMark className="h-9 w-9" /></Link>
            <p className="hidden text-sm text-muted lg:block">{roleLabel} · {t("shell.workspace")}</p>
            <div className="ms-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
              <LanguageToggle />
              <SupportButton compact className="hidden sm:block" />
              <Link href={notifHref} className="relative flex min-h-11 min-w-11 items-center justify-center rounded-control text-pine-800 transition duration-fast hover:bg-faint" aria-label={unread ? t("shell.notificationsAriaUnread", { n: unread }) : t("shell.notificationsAria")}>
                <BellIcon />
                {unread > 0 && <span aria-hidden="true" className="absolute end-0 top-0 rounded-control bg-clay-700 px-1.5 text-[10px] font-semibold tabular-nums text-white">{unread > 99 ? "99+" : unread}</span>}
              </Link>
              <Dropdown
                label={t("shell.accountMenu")}
                items={menu}
                trigger={
                  <>
                    <Avatar name={profile?.name ?? "?"} src={profile?.photoURL} size="sm" />
                    <span className="hidden text-start sm:block">
                      <span dir="auto" className="block max-w-40 truncate text-sm font-bold text-ink-900">{profile?.name}</span>
                      <span className="block text-xs text-muted">{roleLabel}</span>
                    </span>
                  </>
                }
              />
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-shell flex-1 px-4 py-6 pb-24 focus:outline-none sm:px-8 sm:py-8 lg:pb-14">
          {crumbs.length > 0 && <Breadcrumbs items={crumbs} />}
          {children}
        </main>
      </div>

      <MobileTabBar items={items} pathname={pathname} unread={unread} notificationsHref={notifHref} onMenu={() => setOpen(true)} menuLabel={t("shell.openMenu")} />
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
