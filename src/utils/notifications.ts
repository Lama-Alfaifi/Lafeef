import type { AppNotification } from "@/types";

export type NotificationCategory = "membership" | "presidency" | "assessment" | "report";
export type NotificationFilter = "all" | "unread" | NotificationCategory;

export const NOTIFICATION_CATEGORIES: { value: NotificationCategory; label: string }[] = [
  { value: "membership", label: "Memberships" },
  { value: "presidency", label: "Presidency" },
  { value: "assessment", label: "Assessments" },
  { value: "report", label: "Reports" },
];

/** Maps the `type` written by the server to a display category. Unknown types fall under "report" (general updates). */
export function categoryOf(type: string): NotificationCategory {
  if (type.startsWith("membership_")) return "membership";
  if (type.startsWith("president_")) return "presidency";
  if (type.startsWith("assessment_")) return "assessment";
  return "report";
}

export const unreadCount = (items: readonly Pick<AppNotification, "read">[]) => items.filter((n) => !n.read).length;

export function notificationCounts(items: readonly AppNotification[]): Record<NotificationFilter, number> {
  const c: Record<NotificationFilter, number> = { all: items.length, unread: 0, membership: 0, presidency: 0, assessment: 0, report: 0 };
  for (const n of items) {
    if (!n.read) c.unread++;
    c[categoryOf(n.type)]++;
  }
  return c;
}

export function filterNotifications(items: readonly AppNotification[], filter: NotificationFilter): AppNotification[] {
  return items.filter((n) => (filter === "all" ? true : filter === "unread" ? !n.read : categoryOf(n.type) === filter));
}

export interface NotificationGroup { label: "Today" | "Yesterday" | "Earlier this week" | "Earlier"; items: AppNotification[] }

const startOfDay = (ms: number) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/** Newest first, grouped by the user's local calendar day. Empty groups are omitted. */
export function groupByRecency(items: readonly AppNotification[], now: number): NotificationGroup[] {
  const today = startOfDay(now);
  const t0 = new Date(today);
  const daysAgo = (n: number) => new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() - n).getTime();
  const yesterday = daysAgo(1);
  const weekStart = daysAgo(6);
  const groups: NotificationGroup[] = [
    { label: "Today", items: [] },
    { label: "Yesterday", items: [] },
    { label: "Earlier this week", items: [] },
    { label: "Earlier", items: [] },
  ];
  for (const n of [...items].sort((a, b) => b.createdAt - a.createdAt)) {
    const t = n.createdAt;
    const g = t >= today ? 0 : t >= yesterday ? 1 : t >= weekStart ? 2 : 3;
    groups[g]!.items.push(n);
  }
  return groups.filter((g) => g.items.length > 0);
}