import "server-only";
import { HttpError } from "./httpError";

/**
 * Fixed-window rate limiting behind a small store abstraction.
 * The default store is per-instance memory: it slows abuse on one server
 * instance but is not a distributed limit. Swap in a shared store
 * (for example Redis) for strict cross-instance enforcement.
 */
export interface RateLimitPolicy {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  resetAt: number;
}

export interface RateLimitStore {
  hit(key: string, policy: RateLimitPolicy, now: number): RateLimitResult;
  reset(): void;
}

export class MemoryRateLimitStore implements RateLimitStore {
  private buckets = new Map<string, { count: number; resetAt: number }>();

  hit(key: string, policy: RateLimitPolicy, now: number): RateLimitResult {
    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + policy.windowMs };
      this.buckets.set(key, bucket);
    }
    bucket.count += 1;
    const allowed = bucket.count <= policy.limit;
    return {
      allowed,
      limit: policy.limit,
      remaining: Math.max(0, policy.limit - bucket.count),
      retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      resetAt: bucket.resetAt,
    };
  }

  reset(): void {
    this.buckets.clear();
  }
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Route-category policies. Keys add user/club/IP scope at the call site. */
export const RATE_POLICIES = {
  generalIp: { limit: 300, windowMs: MINUTE },
  generalUser: { limit: 240, windowMs: MINUTE },
  publicStats: { limit: 60, windowMs: MINUTE },
  authSession: { limit: 30, windowMs: HOUR },
  ai: { limit: 10, windowMs: HOUR },
  announcementWrite: { limit: 10, windowMs: HOUR },
  announcementRead: { limit: 120, windowMs: MINUTE },
  notificationFanout: { limit: 10, windowMs: HOUR },
  membership: { limit: 20, windowMs: HOUR },
  membershipDecision: { limit: 120, windowMs: HOUR },
  rsvp: { limit: 60, windowMs: HOUR },
  checkin: { limit: 300, windowMs: HOUR },
  checkinPass: { limit: 30, windowMs: HOUR },
  assessmentResponse: { limit: 30, windowMs: HOUR },
  adminWrite: { limit: 60, windowMs: HOUR },
  cron: { limit: 30, windowMs: HOUR },
} as const satisfies Record<string, RateLimitPolicy>;

export type RatePolicyName = keyof typeof RATE_POLICIES;

let store: RateLimitStore = new MemoryRateLimitStore();

/** Test/ops seam for a shared store implementation. */
export function setRateLimitStore(next: RateLimitStore): void {
  store = next;
}

export function resetRateLimits(): void {
  store.reset();
}

export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || req.headers.get("x-real-ip")?.trim() || "unknown";
}

export interface RateLimitScope {
  policy: RatePolicyName;
  route: string;
  userId?: string;
  clubId?: string;
  ip?: string;
  now?: number;
}

export function checkRateLimit(req: Request, scope: RateLimitScope): RateLimitResult {
  const parts = [scope.route, scope.policy];
  if (scope.userId) parts.push(`user:${scope.userId}`);
  if (scope.clubId) parts.push(`club:${scope.clubId}`);
  if (!scope.userId || scope.ip) parts.push(`ip:${scope.ip ?? clientIp(req)}`);
  return store.hit(parts.join("|"), RATE_POLICIES[scope.policy], scope.now ?? Date.now());
}

/** Throws the shared 429 contract: { error, code, retryAfterSeconds } + Retry-After. */
export function enforceRateLimit(req: Request, scope: RateLimitScope): RateLimitResult {
  const result = checkRateLimit(req, scope);
  if (!result.allowed) {
    throw new HttpError(429, "Too many requests, please try again later", {
      code: "rate_limited",
      retryAfterSeconds: result.retryAfterSeconds,
      headers: {
        "retry-after": String(result.retryAfterSeconds),
        "x-ratelimit-limit": String(result.limit),
        "x-ratelimit-remaining": "0",
        "x-ratelimit-reset": String(Math.ceil(result.resetAt / 1000)),
      },
    });
  }
  return result;
}
