"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LockIcon } from "@/components/ui/Icon";
import { StatePage } from "@/components/ui/StatePage";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { Role } from "@/types";
import { ROLE_HOME } from "@/utils/constants";
import { EmailVerificationGate } from "@/components/features/EmailVerificationGate";
import { useAuth } from "./AuthProvider";

export function FullPageSpinner({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-muted" role="status" aria-live="polite">
      <span className="h-10 w-8 animate-pulse rounded-t-full rounded-b-control border-2 border-brass-500 bg-brass-100" aria-hidden="true" />
      {label ?? t("common.loading")}
    </div>
  );
}

/**
 * UX guard only: signed-out visitors go to the login page, and someone on a page that belongs to another
 * role sees an explicit "no access" screen. Real enforcement lives in firestore.rules and the API routes.
 */
export function RoleGuard({ allow, children }: { allow: Role[]; children: React.ReactNode }) {
  const { user, profile, profileError, loading, emailEligibility } = useAuth();
  const { t } = useI18n();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) return <FullPageSpinner />;
  if (!emailEligibility.ok) return <EmailVerificationGate />;
  if (!profile && profileError) {
    return (
      <StatePage
        tone="danger"
        icon={<LockIcon />}
        title={t("guard.noAccessTitle")}
        description={t("login.profileLoadFailedBody")}
      />
    );
  }
  if (!profile) return <FullPageSpinner label={t("guard.settingUp")} />;
  if (!allow.includes(profile.role)) {
    return (
      <StatePage
        tone="danger"
        icon={<LockIcon />}
        title={t("guard.noAccessTitle")}
        description={t("guard.noAccessBody")}
        actions={<Link href={ROLE_HOME[profile.role]} className="inline-flex min-h-11 items-center rounded-control bg-pine-700 px-5 py-2.5 text-sm font-semibold text-white shadow-soft hover:bg-pine-800">{t("guard.goHome")}</Link>}
      />
    );
  }
  return <>{children}</>;
}