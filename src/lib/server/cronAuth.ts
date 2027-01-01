import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { HttpError } from "./http";

export const MIN_CRON_SECRET_LENGTH = 32;

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Cron authorization: constant-time comparison (via fixed-length digests, so
 * length is not leaked) and a minimum secret length. Fails closed with a
 * configuration error when the secret is missing or too short.
 */
export function assertCronAuthorized(
  req: Request,
  secret: string | undefined = process.env.CRON_SECRET,
): void {
  if (!secret || secret.length < MIN_CRON_SECRET_LENGTH) {
    throw new HttpError(500, "Cron is not configured");
  }
  const provided = req.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(provided), digest(`Bearer ${secret}`))) {
    throw new HttpError(401, "Unauthorized");
  }
}
