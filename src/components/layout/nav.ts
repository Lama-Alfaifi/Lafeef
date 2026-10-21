import type { Role } from "@/types";
import type { Crumb } from "@/components/ui/Breadcrumbs";

export interface NavItem { href: string; label: string }

/** Each role only ever sees its own navigation (features of other roles are never rendered). */
export const NAV: Record<Role, NavItem[]> = {
  student: [
    { href: "/home", label: "Home" },
    { href: "/clubs", label: "Explore Clubs" },
    { href: "/my-clubs", label: "My Clubs" },
    { href: "/events", label: "Events" },
    { href: "/news", label: "News" },
    { href: "/assessment", label: "Weekly Assessment" },
    { href: "/activity", label: "My Activity" },
    { href: "/achievements", label: "Achievements" },
    { href: "/profile", label: "Profile" },
    { href: "/notifications", label: "Notifications" },
  ],
  president: [
    { href: "/president/dashboard", label: "Dashboard" },
    { href: "/president/members", label: "Members" },
    { href: "/president/requests", label: "Membership Requests" },
    { href: "/president/events", label: "Events" },
    { href: "/president/hours", label: "Volunteer Hours" },
    { href: "/president/announcements", label: "Announcements" },
    { href: "/president/activities", label: "Activities" },
    { href: "/president/assessments", label: "Weekly Assessments" },
    { href: "/president/analytics", label: "Analytics" },
    { href: "/president/insights", label: "AI Insights" },
    { href: "/president/recommendations", label: "Recommendations" },
    { href: "/president/settings", label: "Club Settings" },
    { href: "/president/notifications", label: "Notifications" },
    { href: "/president/profile", label: "Profile" },
  ],
  admin: [
    { href: "/admin/dashboard", label: "Dashboard" },
    { href: "/admin/clubs", label: "Clubs" },
    { href: "/admin/users", label: "Users" },
    { href: "/admin/categories", label: "Categories" },
    { href: "/admin/events", label: "Events" },
    { href: "/admin/analytics", label: "Analytics" },
    { href: "/admin/reports", label: "Reports" },
    { href: "/admin/notifications", label: "Notifications" },
    { href: "/admin/settings", label: "Settings" },
  ],
};


/** An item is active on its own page and on any page below it. */
export function isNavActive(href: string, pathname: string): boolean {
  return pathname === href || pathname.startsWith(href + "/");
}

const SEGMENT_LABELS: Record<string, string> = { new: "New", edit: "Edit" };

/** Readable label for a URL segment. Anything that looks like an id (Firestore ids contain capitals/digits) is "Details". */
function segmentLabel(segment: string): string {
  const known = SEGMENT_LABELS[segment];
  if (known) return known;
  if (/^[a-z]+(-[a-z]+)*$/.test(segment) && segment.length <= 24) {
    const words = segment.replace(/-/g, " ");
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  return "Details";
}

/** Breadcrumbs derived from the role's navigation. The landing page of each role has none. */
export function breadcrumbsFor(role: Role, pathname: string): Crumb[] {
  const items = NAV[role];
  const home = items[0]!;
  if (pathname === home.href || pathname === "/") return [];
  const last = pathname.split("/").filter(Boolean).pop() ?? "";
  const match = [...items].filter((i) => isNavActive(i.href, pathname)).sort((a, b) => b.href.length - a.href.length)[0];
  const crumbs: Crumb[] = [{ label: home.label, href: home.href }];
  if (!match) return [...crumbs, { label: segmentLabel(last) }];
  const deeper = pathname !== match.href;
  crumbs.push({ label: match.label, href: deeper ? match.href : undefined });
  if (deeper) crumbs.push({ label: segmentLabel(last) });
  return crumbs;
}