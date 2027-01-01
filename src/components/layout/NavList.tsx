"use client";

import Link from "next/link";
import {
  BellIcon, CalendarIcon, ChartIcon, ClipboardIcon, CompassIcon, FileIcon, FlagIcon,
  HomeIcon, InboxIcon, ListIcon, SettingsIcon, SparkIcon, TagIcon, TrophyIcon,
  UserIcon, UsersIcon,
} from "@/components/ui/Icon";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { NAV_LABEL_KEYS } from "@/lib/i18n/navLabels";
import { cn } from "@/utils/format";
import { isNavActive, type NavItem } from "./nav";

type IconFn = (p: { className?: string }) => React.JSX.Element;

/** Icon per route id (href), not per English label, so renames cannot break it. */
const NAV_ICONS: Record<string, IconFn> = {
  "/home": HomeIcon, "/clubs": CompassIcon, "/my-clubs": FlagIcon, "/events": CalendarIcon,
  "/news": FileIcon, "/assessment": ClipboardIcon, "/activity": TrophyIcon,
  "/achievements": TrophyIcon, "/profile": UserIcon, "/notifications": BellIcon,
  "/president/dashboard": HomeIcon, "/president/members": UsersIcon,
  "/president/requests": InboxIcon, "/president/events": CalendarIcon,
  "/president/hours": ClipboardIcon, "/president/announcements": FileIcon,
  "/president/activities": TrophyIcon, "/president/assessments": ClipboardIcon,
  "/president/analytics": ChartIcon, "/president/insights": SparkIcon,
  "/president/recommendations": FlagIcon, "/president/settings": SettingsIcon,
  "/president/notifications": BellIcon, "/president/profile": UserIcon,
  "/admin/dashboard": HomeIcon, "/admin/clubs": FlagIcon, "/admin/users": UsersIcon,
  "/admin/categories": TagIcon, "/admin/events": CalendarIcon, "/admin/analytics": ChartIcon,
  "/admin/reports": FileIcon, "/admin/notifications": BellIcon, "/admin/settings": SettingsIcon,
};

export function navIconFor(href: string): IconFn {
  return NAV_ICONS[href] ?? ListIcon;
}

/**
 * Role navigation as a plain index: words first, one small icon each.
 * Presentational: the shell owns routing state, unread count and the drawer.
 */
export function NavList({ items, pathname, unread, notificationsHref }: {
  items: NavItem[]; pathname: string; unread: number; notificationsHref: string;
}) {
  const { t } = useI18n();
  return (
    <nav className="flex flex-col gap-0.5 px-3 pb-4" aria-label={t("shell.mainNav")}>
      {items.map((item) => {
        const active = isNavActive(item.href, pathname);
        const Icon = navIconFor(item.href);
        const key = NAV_LABEL_KEYS[item.label];
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group relative flex min-h-11 items-center gap-3 px-3 py-2 text-[15px] transition duration-fast",
              active
                ? "bg-faint font-semibold text-ink-900"
                : "text-muted hover:bg-faint hover:text-ink-900",
            )}
          >
            <span aria-hidden="true" className={cn("absolute inset-y-0 start-0 w-0.5", active ? "bg-brass-700" : "bg-transparent")} />
            <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-brass-700" : "text-muted")} />
            <span className="min-w-0 flex-1 break-words">{key ? t(key) : item.label}</span>
            {item.href === notificationsHref && unread > 0 && (
              <span className="rounded-control bg-clay-700 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-white" aria-label={t("shell.unread", { n: unread })}>
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

/** Bottom tab bar (small screens): first destinations + menu for the rest. */
export function MobileTabBar({ items, pathname, unread, notificationsHref, onMenu, menuLabel }: {
  items: NavItem[]; pathname: string; unread: number; notificationsHref: string;
  onMenu: () => void; menuLabel: string;
}) {
  const { t } = useI18n();
  const tabs = items.slice(0, 4);
  return (
    <nav aria-label={t("shell.mainNav")} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {tabs.map((item) => {
          const active = isNavActive(item.href, pathname);
          const Icon = navIconFor(item.href);
          const key = NAV_LABEL_KEYS[item.label];
          const label = key ? t(key) : item.label;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn("relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold", active ? "text-pine-800" : "text-muted")}
              >
                <span aria-hidden="true" className={cn("absolute inset-x-4 top-0 h-0.5", active ? "bg-brass-700" : "bg-transparent")} />
                <span className="relative">
                  <Icon className="h-5 w-5" />
                  {item.href === notificationsHref && unread > 0 && (
                    <span className="absolute -end-3 -top-1 rounded-control bg-clay-700 px-1 text-[10px] font-semibold tabular-nums text-white">{unread > 99 ? "99+" : unread}</span>
                  )}
                </span>
                <span className="max-w-full truncate">{label}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <button type="button" onClick={onMenu} aria-label={menuLabel} className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold text-muted">
            <ListIcon className="h-5 w-5" />
            <span className="max-w-full truncate">{menuLabel}</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
