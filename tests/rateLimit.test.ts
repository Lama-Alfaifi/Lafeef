import { beforeEach, describe, expect, it } from "vitest";
import { checkRateLimit, enforceRateLimit, resetRateLimits } from "@/lib/server/rateLimit";
import { HttpError } from "@/lib/server/httpError";

const req = (ip = "203.0.113.1") => new Request("https://example.test/api/x", { headers: { "x-forwarded-for": ip } });

describe("rate limiting", () => {
  beforeEach(() => resetRateLimits());

  it("allows up to the policy limit, then returns a deterministic 429 contract", () => {
    const now = 1_700_000_000_000;
    for (let i = 0; i < 10; i++) {
      expect(enforceRateLimit(req(), { policy: "ai", route: "/api/analysis/run", userId: "u1", clubId: "c1", now }).allowed).toBe(true);
    }
    try {
      enforceRateLimit(req(), { policy: "ai", route: "/api/analysis/run", userId: "u1", clubId: "c1", now });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(HttpError);
      const err = e as HttpError;
      expect(err.status).toBe(429);
      expect(err.code).toBe("rate_limited");
      expect(err.retryAfterSeconds).toBe(3600);
      expect(err.headers?.["retry-after"]).toBe("3600");
    }
  });

  it("scopes buckets by user and club and resets after the window", () => {
    const now = 1_700_000_000_000;
    for (let i = 0; i < 10; i++) checkRateLimit(req(), { policy: "ai", route: "/r", userId: "u1", clubId: "c1", now });
    expect(checkRateLimit(req(), { policy: "ai", route: "/r", userId: "u2", clubId: "c1", now }).allowed).toBe(true);
    expect(checkRateLimit(req(), { policy: "ai", route: "/r", userId: "u1", clubId: "c2", now }).allowed).toBe(true);
    expect(checkRateLimit(req(), { policy: "ai", route: "/r", userId: "u1", clubId: "c1", now: now + 3_600_000 }).allowed).toBe(true);
  });

  it("limits public traffic by IP", () => {
    const now = 1_700_000_000_000;
    for (let i = 0; i < 60; i++) checkRateLimit(req(), { policy: "publicStats", route: "/api/public/stats", now });
    expect(checkRateLimit(req(), { policy: "publicStats", route: "/api/public/stats", now }).allowed).toBe(false);
    expect(checkRateLimit(req("203.0.113.2"), { policy: "publicStats", route: "/api/public/stats", now }).allowed).toBe(true);
  });
});
