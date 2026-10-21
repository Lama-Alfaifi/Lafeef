import { describe, expect, it } from "vitest";
import { createPass, verifyPass } from "@/lib/checkin/token";
import { checkInState, checkInWindow } from "@/lib/checkin/window";

const SECRET = "test-secret-123456789";
const HOUR = 3_600_000;
const NOW = 1_800_000_000_000;
const claims = { eventId: "evt1", userId: "user1", expiresAt: NOW + HOUR };

describe("check-in pass", () => {
  it("round-trips a valid pass", () => {
    const r = verifyPass(createPass(claims, SECRET), SECRET, NOW);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.claims.eventId).toBe("evt1");
      expect(r.claims.userId).toBe("user1");
    }
  });

  it("rejects a tampered user id", () => {
    const token = createPass(claims, SECRET).replace(".user1.", ".user2.");
    expect(verifyPass(token, SECRET, NOW)).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("rejects a tampered expiry", () => {
    const parts = createPass(claims, SECRET).split(".");
    parts[3] = String(Number(parts[3]) + 100000);
    expect(verifyPass(parts.join("."), SECRET, NOW)).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("rejects a pass signed with another secret", () => {
    const token = createPass(claims, "another-secret-987654321");
    expect(verifyPass(token, SECRET, NOW)).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("rejects an expired pass", () => {
    const token = createPass(claims, SECRET);
    expect(verifyPass(token, SECRET, NOW + 2 * HOUR)).toEqual({ ok: false, reason: "expired" });
  });

  it("rejects malformed input", () => {
    expect(verifyPass("hello", SECRET, NOW)).toEqual({ ok: false, reason: "malformed" });
    expect(verifyPass("v2.a.b.1.x", SECRET, NOW)).toEqual({ ok: false, reason: "malformed" });
    expect(verifyPass("", SECRET, NOW)).toEqual({ ok: false, reason: "malformed" });
  });

  it("refuses ids that could break the token format", () => {
    expect(() => createPass({ ...claims, userId: "a.b" }, SECRET)).toThrow();
  });

  it("refuses a short secret", () => {
    expect(() => createPass(claims, "short")).toThrow();
  });

  it("computes the check-in window", () => {
    const start = NOW;
    expect(checkInWindow(start, start + HOUR)).toEqual({
      opensAt: start - 2 * HOUR,
      closesAt: start + 3 * HOUR,
    });
    expect(checkInWindow(start, null).closesAt).toBe(start + 5 * HOUR);
  });

  it("reports early / open / closed", () => {
    const start = NOW;
    expect(checkInState(start, start - 3 * HOUR)).toBe("early");
    expect(checkInState(start, start - HOUR)).toBe("open");
    expect(checkInState(start, start + 5 * HOUR)).toBe("open");
    expect(checkInState(start, start + 5 * HOUR + 1)).toBe("closed");
  });
});