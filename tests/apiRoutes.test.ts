import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeFirestore } from "./helpers/fakeFirestore";
import { resetRateLimits } from "@/lib/server/rateLimit";
import { HttpError } from "@/lib/server/httpError";

/**
 * Route-level tests: auth, validation, pagination contracts, rate-limit and
 * cache headers, with Firestore/auth replaced by in-memory doubles.
 */
const state = vi.hoisted(() => ({
  db: null as unknown,
  caller: { uid: "student", role: "student", name: "S", email: "s@example.edu" } as
    { uid: string; role: string; name: string; email: string } | null,
  weeklyCalls: 0,
}));

vi.mock("@/lib/firebase/admin", () => ({
  adminDb: () => state.db,
  adminAuth: () => ({ verifyIdToken: async () => ({ uid: "student" }) }),
}));
vi.mock("@/lib/server/auth", () => ({
  requireUser: async (_req: Request, roles?: string[]) => {
    if (!state.caller) throw new HttpError(401, "Not authenticated");
    if (roles && !roles.includes(state.caller.role)) {
      throw new HttpError(403, "You do not have access to this action");
    }
    return state.caller;
  },
  requireClubAccess: async () => {
    if (!state.caller) throw new HttpError(401, "Not authenticated");
    return { caller: state.caller, club: { id: "c1", name: "Club", presidentId: state.caller.uid } };
  },
}));
vi.mock("@/lib/server/cronWeekly", () => ({
  runWeeklyCron: async () => {
    state.weeklyCalls += 1;
    return { status: "completed" };
  },
}));

import { GET as clubsGet } from "@/app/api/clubs/route";
import { GET as feedGet } from "@/app/api/announcements/feed/route";
import { GET as statsGet } from "@/app/api/public/stats/route";
import { GET as healthGet } from "@/app/api/health/route";
import { GET as cronWeeklyGet } from "@/app/api/cron/weekly/route";
import { POST as membershipRequestPost } from "@/app/api/memberships/request/route";

const club = (name: string) => ({
  name, categoryId: "cat", description: "d", mission: "m", goals: [],
  contact: { email: "club@example.edu" }, socialLinks: [], status: "active",
  presidentId: "pres", createdAt: 1, updatedAt: 1,
});

function seedClubs(count: number) {
  const db = new FakeFirestore();
  for (let i = 0; i < count; i++) db.seed(`clubs/c${i}`, club(`Club ${String(i).padStart(2, "0")}`));
  return db;
}

beforeEach(() => {
  resetRateLimits();
  state.caller = { uid: "student", role: "student", name: "S", email: "s@example.edu" };
  state.weeklyCalls = 0;
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/clubs", () => {
  it("returns a cursor page with redacted fields and request id", async () => {
    state.db = seedClubs(5);
    const res = await clubsGet(new Request("http://x/api/clubs?limit=2"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-request-id")).toBeTruthy();
    const body = await res.json() as {
      clubs: { id: string; contact: object }[]; nextCursor: string; hasMore: boolean; limit: number;
    };
    expect(body.clubs.map((c) => c.id)).toEqual(["c0", "c1"]);
    expect(body.clubs[0]?.contact).toEqual({});
    expect(body.hasMore).toBe(true);
    expect(body.limit).toBe(2);

    const next = await clubsGet(new Request(`http://x/api/clubs?limit=2&cursor=${body.nextCursor}`));
    const nextBody = await next.json() as { clubs: { id: string }[] };
    expect(nextBody.clubs.map((c) => c.id)).toEqual(["c2", "c3"]);
  });

  it("clamps oversized limits and rejects bad cursors with 400", async () => {
    state.db = seedClubs(3);
    const clamped = await clubsGet(new Request("http://x/api/clubs?limit=9999"));
    expect((await clamped.json() as { limit: number }).limit).toBe(100);
    const bad = await clubsGet(new Request("http://x/api/clubs?cursor=%%%"));
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ code: "invalid_pagination" });
  });

  it("requires authentication", async () => {
    state.db = seedClubs(1);
    state.caller = null;
    const res = await clubsGet(new Request("http://x/api/clubs"));
    expect(res.status).toBe(401);
  });
});

describe("GET /api/announcements/feed", () => {
  it("serves students across more than 30 clubs", async () => {
    const db = new FakeFirestore();
    for (let i = 0; i < 35; i++) {
      db.seed(`clubs/club${i}`, club(`Club ${i}`));
      db.seed(`club_memberships/club${i}_student`, {
        clubId: `club${i}`, userId: "student", role: "member", status: "approved", requestedAt: i,
      });
      db.seed(`announcements/a${i}`, {
        clubId: `club${i}`, title: `N${i}`, body: "b", pinned: false, createdBy: "p", createdAt: 100 + i,
      });
    }
    state.db = db;
    const res = await feedGet(new Request("http://x/api/announcements/feed?limit=100"));
    const body = await res.json() as { announcements: { id: string }[]; hasMore: boolean };
    expect(body.announcements).toHaveLength(35);
    expect(body.hasMore).toBe(false);
  });

  it("rejects non-students", async () => {
    state.db = new FakeFirestore();
    state.caller = { uid: "root", role: "admin", name: "A", email: "a@example.edu" };
    const res = await feedGet(new Request("http://x/api/announcements/feed"));
    expect(res.status).toBe(403);
  });
});

describe("GET /api/public/stats", () => {
  it("sends HTTP cache headers and honours If-None-Match", async () => {
    state.db = seedClubs(2);
    const res = await statsGet(new Request("http://x/api/public/stats"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("s-maxage=");
    expect(res.headers.get("x-cache")).toBe("miss");
    const etag = res.headers.get("etag");
    expect(etag).toBeTruthy();
    const again = await statsGet(new Request("http://x/api/public/stats", {
      headers: { "if-none-match": etag! },
    }));
    expect(again.status).toBe(304);
    expect(again.headers.get("x-cache")).toBe("hit");
  });
});

describe("GET /api/health", () => {
  it("reports liveness and config presence without values", async () => {
    state.db = new FakeFirestore();
    const res = await healthGet(new Request("http://x/api/health"));
    expect(res.status).toBe(200);
    const body = await res.json() as {
      status: string; checks: { firestore: string; config: Record<string, boolean> };
    };
    expect(body.status).toBe("ok");
    expect(body.checks.firestore).toBe("skipped");
    expect(Object.values(body.checks.config).every((v) => typeof v === "boolean")).toBe(true);
  });
});

describe("cron authorization", () => {
  it("fails closed without the secret and runs with it", async () => {
    state.db = new FakeFirestore();
    const secret = "test-cron-secret-at-least-32-characters";
    process.env.CRON_SECRET = secret;
    const denied = await cronWeeklyGet(new Request("http://x/api/cron/weekly"));
    expect(denied.status).toBe(401);
    expect(state.weeklyCalls).toBe(0);
    const allowed = await cronWeeklyGet(new Request("http://x/api/cron/weekly", {
      headers: { authorization: `Bearer ${secret}` },
    }));
    expect(allowed.status).toBe(200);
    expect(state.weeklyCalls).toBe(1);
    delete process.env.CRON_SECRET;
  });
});

describe("POST /api/memberships/request", () => {
  it("validates the body before touching the domain", async () => {
    state.db = new FakeFirestore();
    const res = await membershipRequestPost(new Request("http://x/api/memberships/request", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ clubId: "bad id with spaces" }),
    }));
    expect(res.status).toBe(400);
  });

  it("rate limits repeated membership requests with the 429 contract", async () => {
    const db = seedClubs(1);
    state.db = db;
    const make = () => membershipRequestPost(new Request("http://x/api/memberships/request", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" },
      body: JSON.stringify({ clubId: "c0" }),
    }));
    let last: Response | null = null;
    for (let i = 0; i < 25; i++) last = await make();
    expect(last?.status).toBe(429);
    expect(last?.headers.get("retry-after")).toBeTruthy();
    expect(await last!.json()).toMatchObject({ code: "rate_limited" });
  });
});
