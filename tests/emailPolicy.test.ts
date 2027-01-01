import { describe, expect, it } from "vitest";
import {
  evaluateEmailEligibility,
  parseAllowedEmailDomains,
  serverEmailPolicy,
} from "@/lib/auth/emailPolicy";

describe("university email policy", () => {
  it("parses and normalizes configured domains", () => {
    expect(parseAllowedEmailDomains(" @Example.EDU, student.example.edu; bad_domain, example.edu ")).toEqual([
      "example.edu",
      "student.example.edu",
    ]);
    expect(parseAllowedEmailDomains(undefined)).toEqual([]);
  });

  it("requires a verified address on an allowed domain in production", () => {
    const config = { allowedDomains: ["example.edu"], nodeEnv: "production" };
    expect(evaluateEmailEligibility({ email: "a@example.edu", emailVerified: true }, config)).toEqual({ ok: true });
    expect(evaluateEmailEligibility({ email: "a@example.edu", emailVerified: false }, config)).toEqual({
      ok: false, reason: "unverified",
    });
    expect(evaluateEmailEligibility({ email: "a@other.edu", emailVerified: true }, config)).toEqual({
      ok: false, reason: "domain_not_allowed",
    });
    expect(evaluateEmailEligibility({ email: "a@sub.example.edu", emailVerified: true }, config).ok).toBe(false);
  });

  it("fails closed in production when no domain is configured", () => {
    expect(
      evaluateEmailEligibility(
        { email: "a@example.edu", emailVerified: true },
        { allowedDomains: [], nodeEnv: "production" },
      ),
    ).toEqual({ ok: false, reason: "domains_not_configured" });
  });

  it("ignores development allowances in production", () => {
    const config = {
      allowedDomains: ["example.edu"],
      devAllowedEmails: ["tester@personal.example"],
      devAllowUnverified: true,
      nodeEnv: "production",
    };
    expect(evaluateEmailEligibility({ email: "tester@personal.example", emailVerified: false }, config).ok).toBe(false);
    expect(evaluateEmailEligibility({ email: "tester@personal.example", emailVerified: true }, config).ok).toBe(false);
  });

  it("allows explicit local test addresses and emulator-style unverified mail outside production", () => {
    expect(
      evaluateEmailEligibility(
        { email: "tester@personal.example", emailVerified: false },
        { allowedDomains: ["example.edu"], devAllowedEmails: ["tester@personal.example"], nodeEnv: "development" },
      ),
    ).toEqual({ ok: true });
    const policy = serverEmailPolicy({
      NODE_ENV: "development",
      ALLOWED_EMAIL_DOMAINS: "example.edu",
      FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
    } as NodeJS.ProcessEnv);
    expect(evaluateEmailEligibility({ email: "a@example.edu", emailVerified: false }, policy)).toEqual({ ok: true });
  });
});
