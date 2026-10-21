import { describe, expect, it } from "vitest";
import { categoryOf, filterNotifications, groupByRecency, notificationCounts, unreadCount } from "@/utils/notifications";
import { improvementMessage } from "@/utils/recommendations";
import type { AppNotification } from "@/types";

const NOW = new Date(2026, 9, 7, 12, 0).getTime(); // 7 Oct 2026, local noon
const at = (daysAgo: number, hour = 9) => new Date(2026, 9, 7 - daysAgo, hour).getTime();
const n = (id: string, type: string, createdAt: number, read = false): AppNotification => ({ id, userId: "u", type, title: id, body: "", read, createdAt });

describe("notification categories", () => {
  it("maps every server type to a category", () => {
    expect(categoryOf("membership_request")).toBe("membership");
    expect(categoryOf("membership_approved")).toBe("membership");
    expect(categoryOf("president_assignment")).toBe("presidency");
    expect(categoryOf("president_replaced")).toBe("presidency");
    expect(categoryOf("assessment_new")).toBe("assessment");
    expect(categoryOf("report_ready")).toBe("report");
    expect(categoryOf("recommendation_new")).toBe("report");
    expect(categoryOf("recommendation_result")).toBe("report");
  });
  it("counts and filters by read state and category", () => {
    const items = [n("a", "assessment_new", at(0), true), n("b", "membership_request", at(0)), n("c", "report_ready", at(1))];
    expect(unreadCount(items)).toBe(2);
    expect(notificationCounts(items)).toEqual({ all: 3, unread: 2, membership: 1, presidency: 0, assessment: 1, report: 1 });
    expect(filterNotifications(items, "unread").map((x) => x.id)).toEqual(["b", "c"]);
    expect(filterNotifications(items, "assessment").map((x) => x.id)).toEqual(["a"]);
    expect(filterNotifications(items, "all")).toHaveLength(3);
  });
});

describe("grouping by recency", () => {
  it("groups by local calendar day, newest first, and omits empty groups", () => {
    const items = [n("old", "x", at(20)), n("y", "x", at(1, 23)), n("t1", "x", at(0, 8)), n("t2", "x", at(0, 11)), n("w", "x", at(4))];
    const groups = groupByRecency(items, NOW);
    expect(groups.map((g) => g.label)).toEqual(["Today", "Yesterday", "Earlier this week", "Earlier"]);
    expect(groups[0]!.items.map((x) => x.id)).toEqual(["t2", "t1"]);
    expect(groupByRecency([n("t", "x", at(0))], NOW).map((g) => g.label)).toEqual(["Today"]);
    expect(groupByRecency([], NOW)).toEqual([]);
  });
  it("treats seven days ago as earlier", () => {
    expect(groupByRecency([n("a", "x", at(6))], NOW)[0]!.label).toBe("Earlier this week");
    expect(groupByRecency([n("a", "x", at(7))], NOW)[0]!.label).toBe("Earlier");
  });
});

describe("recommendation result message", () => {
  it("describes the change without claiming a cause", () => {
    const m = improvementMessage("Engagement", 3, 3.8);
    expect(m.body).toBe("Score increased after the recommendation was implemented: Engagement went from 3.0 to 3.8 (+0.8). Other factors may also have contributed.");
    expect(m.body.toLowerCase()).not.toMatch(/because|caused|due to|thanks to/);
    expect(improvementMessage("Engagement", 4, 3.1).body).toContain("Score decreased after");
    expect(improvementMessage("Engagement", 4, 4.1).body).toContain("Score remained stable after");
  });
});