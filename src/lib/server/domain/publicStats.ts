import "server-only";
import { createHash } from "node:crypto";
import type { Firestore, Query } from "firebase-admin/firestore";
import { chunk } from "@/lib/pagination";
import { incrementCounter, logEvent } from "../observability";

export interface PublicStats {
  students: number;
  clubs: number;
  events: number;
  memberships: number;
  improvements: number;
  featuredClubs: { id: string; name: string; category: string; description: string }[];
  upcomingEvents: { id: string; title: string; startsAt: number; clubName: string }[];
}

export const PUBLIC_STATS_CACHE_DOC = "public_stats_cache/current";
export const DEFAULT_PUBLIC_STATS_TTL_MS = 5 * 60_000;

/** TTL is clamped so a misconfiguration cannot hammer or freeze Firestore. */
export function resolvePublicStatsTtlMs(raw: string | undefined = process.env.PUBLIC_STATS_TTL_MS): number {
  const value = Number(raw);
  if (!raw || !Number.isFinite(value)) return DEFAULT_PUBLIC_STATS_TTL_MS;
  return Math.min(60 * 60_000, Math.max(30_000, Math.floor(value)));
}

/**
 * Computes public aggregates with bounded reads only: count aggregations,
 * at most 6 featured clubs, at most 50 candidate events, and batch-loaded
 * names for those rows. Only active clubs appear; no contact/member data.
 */
export async function loadPublicStats(db: Firestore, now = Date.now()): Promise<PublicStats> {
  const count = async (q: Query) => (await q.count().get()).data().count;
  const [students, clubs, events, memberships, improvements, featured, eventDocs] = await Promise.all([
    count(db.collection("users").where("role", "==", "student")),
    count(db.collection("clubs").where("status", "==", "active")),
    count(db.collection("events")),
    count(db.collection("club_memberships").where("status", "==", "approved")),
    count(db.collection("recommendations").where("status", "==", "completed")),
    db.collection("clubs").where("status", "==", "active").orderBy("name").limit(6).get(),
    db.collection("events").where("startsAt", ">=", now).orderBy("startsAt").limit(50).get(),
  ]);

  const categoryIds = [...new Set(featured.docs.map((d) => String(d.data().categoryId ?? "")).filter(Boolean))];
  const categoryDocs = categoryIds.length
    ? await db.getAll(...categoryIds.map((id) => db.doc(`categories/${id}`)))
    : [];
  const categories = new Map(categoryDocs.filter((d) => d.exists)
    .map((d) => [d.id, String(d.data()?.name ?? "")]));
  const featuredClubs = featured.docs.map((d) => {
    const c = d.data();
    return {
      id: d.id,
      name: String(c.name ?? ""),
      category: categories.get(String(c.categoryId)) ?? "",
      description: String(c.description ?? "").slice(0, 140),
    };
  });

  // Resolve only the candidate events' clubs; inactive/archived are dropped.
  const clubIds = [...new Set(eventDocs.docs.map((d) => String(d.data().clubId ?? "")).filter(Boolean))];
  const clubDocs = (await Promise.all(
    chunk(clubIds, 100).map((ids) => db.getAll(...ids.map((id) => db.doc(`clubs/${id}`)))),
  )).flat();
  const activeNames = new Map(clubDocs
    .filter((d) => d.exists && d.data()?.status === "active")
    .map((d) => [d.id, String(d.data()?.name ?? "")]));
  const upcomingEvents = eventDocs.docs
    .filter((d) => activeNames.has(String(d.data().clubId)) && !d.data().archivedAt)
    .slice(0, 4)
    .map((d) => {
      const e = d.data();
      return {
        id: d.id, title: String(e.title ?? ""), startsAt: Number(e.startsAt ?? 0),
        clubName: activeNames.get(String(e.clubId)) ?? "",
      };
    });

  return { students, clubs, events, memberships, improvements, featuredClubs, upcomingEvents };
}

interface CacheDoc {
  data?: PublicStats;
  updatedAt?: number;
  expiresAt?: number;
  refreshLockUntil?: number;
}

export interface CachedPublicStats {
  data: PublicStats;
  cache: "hit" | "miss" | "stale";
  updatedAt: number;
  ttlMs: number;
}

/**
 * Shared (cross-instance) cache in Firestore with TTL and a refresh lock:
 * one instance recomputes while others serve the stale snapshot. There is
 * no manual invalidation hook; freshness is bounded by the TTL, and an
 * operator can force a refresh by deleting `public_stats_cache/current`.
 */
export async function getPublicStats(
  db: Firestore,
  opts: { now?: number; ttlMs?: number } = {},
): Promise<CachedPublicStats> {
  const now = opts.now ?? Date.now();
  const ttlMs = opts.ttlMs ?? resolvePublicStatsTtlMs();
  const ref = db.doc(PUBLIC_STATS_CACHE_DOC);
  const snap = await ref.get();
  const cached = (snap.exists ? snap.data() : undefined) as CacheDoc | undefined;

  if (cached?.data && typeof cached.expiresAt === "number" && cached.expiresAt > now) {
    incrementCounter("public_stats_cache_hits");
    return { data: cached.data, cache: "hit", updatedAt: cached.updatedAt ?? now, ttlMs };
  }

  // Claim the refresh slot; losers serve stale data instead of stampeding.
  let claimed = false;
  try {
    claimed = await db.runTransaction(async (tx) => {
      const current = (await tx.get(ref)).data() as CacheDoc | undefined;
      if (current?.data && typeof current.expiresAt === "number" && current.expiresAt > now) return false;
      if (typeof current?.refreshLockUntil === "number" && current.refreshLockUntil > now) return false;
      tx.set(ref, { refreshLockUntil: now + 30_000 }, { merge: true });
      return true;
    });
  } catch {
    claimed = !cached?.data; // cache unavailable: compute rather than fail
  }

  if (!claimed && cached?.data) {
    incrementCounter("public_stats_cache_stale");
    logEvent("public_stats_stale_served", { ageMs: now - (cached.updatedAt ?? now) });
    return { data: cached.data, cache: "stale", updatedAt: cached.updatedAt ?? now, ttlMs };
  }

  const data = await loadPublicStats(db, now);
  incrementCounter("public_stats_cache_misses");
  try {
    await ref.set({ data, updatedAt: now, expiresAt: now + ttlMs, refreshLockUntil: 0 }, { merge: true });
  } catch {
    // A failed cache write must not fail the public page.
    logEvent("public_stats_cache_write_failed", {}, "warn");
  }
  return { data, cache: "miss", updatedAt: now, ttlMs };
}

/** Stable ETag for HTTP conditional requests. */
export function publicStatsEtag(data: PublicStats): string {
  return `"${createHash("sha256").update(JSON.stringify(data)).digest("hex").slice(0, 32)}"`;
}
