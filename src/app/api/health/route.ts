import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { counterSnapshot, logEvent, reportError, requestId } from "@/lib/server/observability";
import { enforceRateLimit } from "@/lib/server/rateLimit";
import { HttpError } from "@/lib/server/httpError";

const startedAt = Date.now();

const CONFIG_KEYS = [
  "FIREBASE_ADMIN_PROJECT_ID", "FIREBASE_ADMIN_CLIENT_EMAIL", "FIREBASE_ADMIN_PRIVATE_KEY",
  "CRON_SECRET", "CHECKIN_SECRET", "ALLOWED_EMAIL_DOMAINS", "SEMESTER_END_DATES",
] as const;

/**
 * Liveness (default) is cheap and dependency-free. Readiness (`?ready=1`)
 * also pings Firestore with a timeout. Only presence booleans are exposed,
 * never configuration values.
 */
export async function GET(req: Request) {
  const id = requestId(req);
  try {
    enforceRateLimit(req, { policy: "publicStats", route: "/api/health" });
  } catch (e) {
    if (e instanceof HttpError) {
      return NextResponse.json({ error: e.message, code: e.code }, { status: e.status, headers: e.headers });
    }
    throw e;
  }
  const ready = new URL(req.url).searchParams.get("ready") === "1";
  const config = Object.fromEntries(CONFIG_KEYS.map((key) => [key, Boolean(process.env[key])]));
  let firestore: "ok" | "error" | "skipped" = "skipped";
  if (ready) {
    try {
      await Promise.race([
        adminDb().doc("public_stats_cache/current").get(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000)),
      ]);
      firestore = "ok";
    } catch (error) {
      firestore = "error";
      reportError("health_readiness_failed", error, { requestId: id, route: "/api/health" });
    }
  }
  const ok = firestore !== "error";
  logEvent("health_check", { requestId: id, ready, firestore });
  return NextResponse.json(
    {
      status: ok ? "ok" : "degraded",
      ready,
      uptimeMs: Date.now() - startedAt,
      checks: { config, firestore },
      counters: counterSnapshot(),
    },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store", "x-request-id": id } },
  );
}
