import { createHmac, timingSafeEqual } from "node:crypto";

export interface PassClaims {
  eventId: string;
  userId: string;
  /** epoch ms */
  expiresAt: number;
}

export type PassResult =
  | { ok: true; claims: PassClaims }
  | { ok: false; reason: "malformed" | "bad_signature" | "expired" };

const VERSION = "v1";
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const MIN_SECRET = 16;

function sign(secret: string, data: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

function assertSecret(secret: string): void {
  if (secret.length < MIN_SECRET) {
    throw new Error("CHECKIN_SECRET must be at least 16 characters.");
  }
}

export function createPass(claims: PassClaims, secret: string): string {
  assertSecret(secret);
  if (!ID.test(claims.eventId) || !ID.test(claims.userId)) {
    throw new Error("Invalid id for check-in pass.");
  }
  const exp = Math.floor(claims.expiresAt / 1000);
  const body = `${VERSION}.${claims.eventId}.${claims.userId}.${exp}`;
  return `${body}.${sign(secret, body)}`;
}

export function verifyPass(token: string, secret: string, now: number = Date.now()): PassResult {
  assertSecret(secret);
  const parts = token.trim().split(".");
  if (parts.length !== 5 || parts[0] !== VERSION) return { ok: false, reason: "malformed" };
  const [, eventId, userId, expStr, sig] = parts;
  if (!ID.test(eventId) || !ID.test(userId) || !/^\d{1,12}$/.test(expStr)) {
    return { ok: false, reason: "malformed" };
  }
  const expected = Buffer.from(sign(secret, `${VERSION}.${eventId}.${userId}.${expStr}`));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { ok: false, reason: "bad_signature" };
  }
  const expiresAt = Number(expStr) * 1000;
  if (now > expiresAt) return { ok: false, reason: "expired" };
  return { ok: true, claims: { eventId, userId, expiresAt } };
}

