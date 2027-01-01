"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { StatePage } from "@/components/ui/StatePage";
import { LockIcon } from "@/components/ui/Icon";
import { useAuth } from "@/lib/auth/AuthProvider";
import { toUserMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n/I18nProvider";

/** Shown until the signed-in account has a verified university email. */
export function EmailVerificationGate() {
  const { user, emailEligibility, resendVerification, refreshAuth, signOut } = useAuth();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reason = emailEligibility.ok ? null : emailEligibility.reason;

  async function run(fn: () => Promise<void>, after?: () => void) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      after?.();
    } catch (e) {
      setError(toUserMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <StatePage
      tone="neutral"
      icon={<LockIcon />}
      title={t("verify.title")}
      description={
        reason === "unverified"
          ? t("verify.body", { email: user?.email ?? "" })
          : reason === "domains_not_configured"
            ? t("verify.configBody")
            : t("verify.domainBody")
      }
      actions={
        <div className="flex flex-col items-center gap-3">
          {sent && <Alert tone="success">{t("verify.resent")}</Alert>}
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="flex flex-wrap items-center justify-center gap-2">
          {reason === "unverified" && (
            <Button loading={busy} onClick={() => run(resendVerification, () => setSent(true))}>
              {t("verify.resend")}
            </Button>
          )}
          <Button variant="secondary" loading={busy} onClick={() => run(refreshAuth)}>
            {t("verify.refresh")}
          </Button>
            <Button variant="ghost" onClick={() => signOut()}>
              {t("common.logout")}
            </Button>
          </div>
        </div>
      }
    />
  );
}
