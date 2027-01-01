/** Verified university-email policy, shared by client UX and server enforcement. */

export type EmailEligibility =
  | { ok: true }
  | { ok: false; reason: "missing_email" | "unverified" | "domain_not_allowed" | "domains_not_configured" };

export interface EmailPolicyConfig {
  allowedDomains: string[];
  /** Exact addresses allowed only outside production (local/staging testing). */
  devAllowedEmails?: string[];
  /** Allows unverified mail only outside production (emulator/local testing). */
  devAllowUnverified?: boolean;
  nodeEnv?: string;
}

const DOMAIN = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** Parses a comma/space separated domain list; invalid entries are dropped. */
export function parseAllowedEmailDomains(raw: string | undefined): string[] {
  if (!raw) return [];
  const domains = raw
    .split(/[\s,;]+/)
    .map((d) => d.trim().toLowerCase().replace(/^@/, "").replace(/\.$/, ""))
    .filter((d) => DOMAIN.test(d));
  return [...new Set(domains)];
}

export function parseEmailList(raw: string | undefined): string[] {
  if (!raw) return [];
  return [...new Set(raw.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@")))];
}

export function emailDomain(email: string | null | undefined): string | null {
  if (!email) return null;
  const at = email.trim().toLowerCase().lastIndexOf("@");
  if (at <= 0 || at === email.trim().length - 1) return null;
  return email.trim().toLowerCase().slice(at + 1).replace(/\.$/, "");
}

export function isProduction(nodeEnv: string | undefined = process.env.NODE_ENV): boolean {
  return nodeEnv === "production";
}

/**
 * Production fails closed: a verified address on a configured domain is required.
 * Development allowances are ignored in production even if their flags are set.
 */
export function evaluateEmailEligibility(
  input: { email?: string | null; emailVerified?: boolean },
  config: EmailPolicyConfig,
): EmailEligibility {
  const email = input.email?.trim().toLowerCase() ?? "";
  if (!email || !emailDomain(email)) return { ok: false, reason: "missing_email" };
  const production = isProduction(config.nodeEnv);
  const devEmail = !production && (config.devAllowedEmails ?? []).includes(email);
  if (!input.emailVerified && !(devEmail || (!production && config.devAllowUnverified))) {
    return { ok: false, reason: "unverified" };
  }
  if (devEmail) return { ok: true };
  if (config.allowedDomains.length === 0) {
    // Local development without a configured university domain stays usable;
    // production must configure ALLOWED_EMAIL_DOMAINS before launch.
    return production ? { ok: false, reason: "domains_not_configured" } : { ok: true };
  }
  return config.allowedDomains.includes(emailDomain(email)!)
    ? { ok: true }
    : { ok: false, reason: "domain_not_allowed" };
}

/** Server config from environment. Never hard-code a university domain. */
export function serverEmailPolicy(env: NodeJS.ProcessEnv = process.env): EmailPolicyConfig {
  return {
    allowedDomains: parseAllowedEmailDomains(env.ALLOWED_EMAIL_DOMAINS),
    devAllowedEmails: parseEmailList(env.DEV_ALLOWED_EMAILS),
    devAllowUnverified:
      env.AUTH_DEV_ALLOW_UNVERIFIED_EMAIL === "true" || Boolean(env.FIREBASE_AUTH_EMULATOR_HOST),
    nodeEnv: env.NODE_ENV,
  };
}

/** Public mirror used only for UX states; the server re-checks every request. */
export function clientEmailPolicy(): EmailPolicyConfig {
  return {
    allowedDomains: parseAllowedEmailDomains(process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS),
    devAllowedEmails: parseEmailList(process.env.NEXT_PUBLIC_DEV_ALLOWED_EMAILS),
    devAllowUnverified: process.env.NEXT_PUBLIC_AUTH_DEV_ALLOW_UNVERIFIED_EMAIL === "true",
    nodeEnv: process.env.NODE_ENV,
  };
}
