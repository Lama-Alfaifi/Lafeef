import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AiError } from "@/lib/ai/client";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Wraps a route handler: JSON in/out, consistent error mapping, no stack traces leaked. */
export function handle(fn: (req: Request) => Promise<unknown>) {
  return async (req: Request) => {
    try {
      return NextResponse.json(await fn(req));
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      if (e instanceof ZodError) return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
      if (e instanceof AiError) return NextResponse.json({ error: "AI service unavailable, try again later" }, { status: 502 });
      console.error(e);
      return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
  };
}
