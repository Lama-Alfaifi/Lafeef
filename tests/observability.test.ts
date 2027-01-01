import { afterEach, describe, expect, it, vi } from "vitest";
import {
  counterSnapshot, incrementCounter, logEvent, reportError, requestId,
  resetCounters, sanitizeLogFields, setErrorReporter,
} from "@/lib/server/observability";
import {
  getPublicStats, loadPublicStats, publicStatsEtag, resolvePublicStatsTtlMs,
} from "@/lib/server/domain/publicStats";
import { FakeFirestore, asFirestore } from "./helpers/fakeFirestore";

afterEach(() => {
  setErrorReporter(null);
  resetCounters();
  vi.restoreAllMocks();
});

describe("observability", () => {
  it("strips sensitive fields from structured logs", () => {
    expect(sanitizeLogFields({
      route: "/api/x", status: 200, email: "a@example.edu", body: "secret",
      prompt: "p", token: "t", count: 3,
    })).toEqual({ route: "/api/x", status: 200, count: 3 });
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    logEvent("api_request", { route: "/api/x", email: "a@example.edu" });
    const line = JSON.parse(String(spy.mock.calls[0]?.[0])) as Record<string, unknown>;
    expect(line).toMatchObject({ event: "api_request", route: "/api/x" });
    expect(line).not.toHaveProperty("email");
  });

  it("reports errors through the hook without payloads or stacks", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reports: unknown[] = [];
    setErrorReporter((r) => reports.push(r));
    reportError("api_unhandled_error", new Error("boom"), {
      requestId: "req-1", route: "/api/x", fields: { clubId: "c1", body: "no" },
    });
    expect(reports).toEqual([{
      event: "api_unhandled_error", requestId: "req-1", route: "/api/x",
      errorName: "Error", errorMessage: "boom", fields: { clubId: "c1" },
    }]);
  });

  it("keeps counters and validates incoming request ids", () => {
    incrementCounter("http_requests", 2);
    incrementCounter("http_5xx");
    expect(counterSnapshot()).toEqual({ http_5xx: 1, http_requests: 2 });
    const req = new Request("http://x/", { headers: { "x-request-id": "abc-123" } });
    expect(requestId(req)).toBe("abc-123");
    const bad = new Request("http://x/", { headers: { "x-request-id": "bad id with spaces" } });
    expect(requestId(bad)).not.toBe("bad id with spaces");
  });
});

function seedStats() {
  return new FakeFirestore()
    .seed("users/s1", { role: "student", createdAt: 1 })
    .seed("users/a1", { role: "admin", createdAt: 1 })
    .seed("categories/cat1", { name: "Tech", createdAt: 1 })
    .seed("clubs/active", {
      name: "Active", categoryId: "cat1", description: "d", status: "active", createdAt: 1,
    })
    .seed("clubs/inactive", {
      name: "Hidden", categoryId: "cat1", description: "d", status: "inactive", createdAt: 1,
    })
    .seed("events/e1", { clubId: "active", title: "Open", startsAt: 2000 })
    .seed("events/e2", { clubId: "inactive", title: "Secret", startsAt: 1500 })
    .seed("events/e3", { clubId: "active", title: "Archived", startsAt: 1600, archivedAt: 1700 })
    .seed("events/e4", { clubId: "missing", title: "Orphan", startsAt: 1400 })
    .seed("club_memberships/m1", { clubId: "active", userId: "s1", status: "approved", requestedAt: 1 })
    .seed("recommendations/r1", { clubId: "active", status: "completed", createdAt: 1 });
}

describe("public stats shared cache", () => {
  it("only exposes active clubs and their upcoming events", async () => {
    const stats = await loadPublicStats(asFirestore(seedStats()), 1000);
    expect(stats).toMatchObject({ students: 1, clubs: 1, memberships: 1, improvements: 1 });
    expect(stats.featuredClubs).toEqual([
      { id: "active", name: "Active", category: "Tech", description: "d" },
    ]);
    expect(stats.upcomingEvents).toEqual([
      { id: "e1", title: "Open", startsAt: 2000, clubName: "Active" },
    ]);
    expect(publicStatsEtag(stats)).toBe(publicStatsEtag({ ...stats }));
  });

  it("serves the shared snapshot until TTL, then refreshes", async () => {
    const db = seedStats();
    const first = await getPublicStats(asFirestore(db), { now: 1000, ttlMs: 60_000 });
    expect(first.cache).toBe("miss");
    db.seed("users/s2", { role: "student", createdAt: 2 });
    const hit = await getPublicStats(asFirestore(db), { now: 2000, ttlMs: 60_000 });
    expect(hit.cache).toBe("hit");
    expect(hit.data.students).toBe(1); // snapshot, not a recompute
    const refreshed = await getPublicStats(asFirestore(db), { now: 100_000, ttlMs: 60_000 });
    expect(refreshed.cache).toBe("miss");
    expect(refreshed.data.students).toBe(2);
  });

  it("serves stale while another instance holds the refresh lock", async () => {
    const db = seedStats();
    await getPublicStats(asFirestore(db), { now: 1000, ttlMs: 1000 });
    const cache = db.raw("public_stats_cache/current")!;
    db.seed("public_stats_cache/current", { ...cache, refreshLockUntil: 999_999 });
    const stale = await getPublicStats(asFirestore(db), { now: 5000, ttlMs: 1000 });
    expect(stale.cache).toBe("stale");
    expect(stale.data.students).toBe(1);
  });

  it("clamps the TTL", () => {
    expect(resolvePublicStatsTtlMs(undefined)).toBe(300_000);
    expect(resolvePublicStatsTtlMs("1")).toBe(30_000);
    expect(resolvePublicStatsTtlMs("999999999")).toBe(3_600_000);
  });
});
