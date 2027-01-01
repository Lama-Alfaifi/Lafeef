import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getPublicStats, publicStatsEtag, type PublicStats } from "@/lib/server/domain/publicStats";
import { HttpError } from "@/lib/server/http";
import { reportError, requestId } from "@/lib/server/observability";
import { enforceRateLimit } from "@/lib/server/rateLimit";

export type { PublicStats };

/**
 * Public, read-only aggregates. Shared Firestore snapshot cache (TTL,
 * stale-while-refresh) plus HTTP caching so the landing page can never
 * hammer Firestore, across any number of server instances.
 */
export async function GET(req: Request) {
  const id = requestId(req);
  try {
    enforceRateLimit(req, { policy: "publicStats", route: "/api/public/stats" });
    const { data, cache, ttlMs } = await getPublicStats(adminDb());
    const etag = publicStatsEtag(data);
    const headers = {
      "cache-control": `public, s-maxage=${Math.floor(ttlMs / 1000)}, stale-while-revalidate=60`,
      etag,
      "x-cache": cache,
      "x-request-id": id,
    };
    if (req.headers.get("if-none-match") === etag) {
      return new NextResponse(null, { status: 304, headers });
    }
    return NextResponse.json(data, { headers });
  } catch (e) {
    if (e instanceof HttpError) {
      return NextResponse.json(
        { error: e.message, code: e.code, retryAfterSeconds: e.retryAfterSeconds },
        { status: e.status, headers: { ...e.headers, "x-request-id": id } },
      );
    }
    reportError("public_stats_failed", e, { requestId: id, route: "/api/public/stats" });
    return NextResponse.json(
      { error: "Statistics are unavailable right now" },
      { status: 503, headers: { "x-request-id": id } },
    );
  }
}
