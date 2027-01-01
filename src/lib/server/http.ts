import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AiError } from "@/lib/ai/client";
import { HttpError } from "./httpError";
import { enforceRateLimit } from "./rateLimit";
import { PaginationError } from "@/lib/pagination";
import { incrementCounter, logEvent, reportError, requestId } from "./observability";

export { HttpError };

export interface HandleOptions {
  /** Skip only for routes with their own stricter/general handling. */
  skipGeneralRateLimit?: boolean;
  route?: string;
}

/** Wraps a route handler: JSON in/out, consistent errors, no stack traces leaked. */
export function handle(fn: (req: Request) => Promise<unknown>, options: HandleOptions = {}) {
  return async (req: Request) => {
    const id = requestId(req);
    const started = Date.now();
    const route = new URL(req.url).pathname;
    const finish = (res: NextResponse) => {
      res.headers.set("x-request-id", id);
      incrementCounter("http_requests");
      if (res.status >= 500) incrementCounter("http_5xx");
      logEvent("api_request", {
        requestId: id, route, method: req.method, status: res.status,
        durationMs: Date.now() - started,
      }, res.status >= 500 ? "error" : "info");
      return res;
    };
    try {
      if (!options.skipGeneralRateLimit) {
        enforceRateLimit(req, { policy: "generalIp", route: options.route ?? route });
      }
      return finish(NextResponse.json(await fn(req)));
    } catch (e) {
      if (e instanceof HttpError) {
        return finish(NextResponse.json(
          {
            error: e.message,
            ...(e.code ? { code: e.code } : {}),
            ...(e.retryAfterSeconds ? { retryAfterSeconds: e.retryAfterSeconds } : {}),
          },
          { status: e.status, headers: e.headers },
        ));
      }
      if (e instanceof PaginationError) return finish(NextResponse.json({ error: e.message, code: e.code }, { status: 400 }));
      if (e instanceof ZodError) return finish(NextResponse.json({ error: "Invalid request body" }, { status: 400 }));
      if (e instanceof SyntaxError) return finish(NextResponse.json({ error: "Invalid request body" }, { status: 400 }));
      if (e instanceof AiError) { reportError("ai_request_failed", e, { requestId: id, route }); return finish(NextResponse.json({ error: "AI service unavailable, try again later" }, { status: 502 })); }
      reportError("api_unhandled_error", e, { requestId: id, route });
      return finish(NextResponse.json({ error: "Internal server error" }, { status: 500 }));
    }
  };
}
