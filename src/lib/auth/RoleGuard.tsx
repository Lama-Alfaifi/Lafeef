"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LockIcon } from "@/components/ui/Icon";
import { StatePage } from "@/components/ui/StatePage";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { Role } from "@/types";
import { ROLE_HOME } from "@/utils/constants";
import { useAuth } from "./AuthProvider";

export function FullPageSpinner({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen items-center justify-center text-slate-500" role="status" aria-live="polite">
      <span className="me-3 h-5 w-5 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" aria-hidden="true" />
      {label ?? t("common.loading")}
    </div>
  );
}

/**
 * UX guard only: signed-out visitors go to the login page, and someone on a page that belongs to another
 * role sees an explicit "no access" screen. Real enforcement lives in firestore.rules and the API routes.
 */
export function RoleGuard({ allow, children }: { allow: Role[]; children: React.ReactNode }) {
  const { user, profile, loading } = useAuth();
  const { t } = useI18n();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) return <FullPageSpinner />;
  if (!profile) return <FullPageSpinner label={t("guard.settingUp")} />;
  if (!allow.includes(profile.role)) {
    return (
      <StatePage
        tone="danger"
        icon={<LockIcon />}
        title={t("guard.noAccessTitle")}
        description={t("guard.noAccessBody")}
        actions={<Link href={ROLE_HOME[profile.role]} className="inline-flex items-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">{t("guard.goHome")}</Link>}
      />
    );
  }
  return <>{children}</>;
}