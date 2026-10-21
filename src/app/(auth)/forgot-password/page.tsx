"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthCard } from "@/components/features/AuthCard";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input } from "@/components/ui/Field";
import { useAuth } from "@/lib/auth/AuthProvider";
import { authErrorMessage } from "@/lib/auth/errors";
import { useI18n } from "@/lib/i18n/I18nProvider";

export default function ForgotPasswordPage() {
  const { resetPassword } = useAuth();
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await resetPassword(email);
      setSent(true);
    } catch (err) {
      const code = (err as { code?: string }).code;
      // Don't reveal whether an address is registered.
      if (code === "auth/user-not-found") setSent(true);
      else setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title={t("forgot.title")}
      subtitle={t("forgot.subtitle")}
      footer={<Link className="font-medium text-brand-600 hover:underline" href="/login">{t("forgot.back")}</Link>}
    >
      {sent ? (
        <p className="rounded-lg bg-mint-50 px-3 py-3 text-sm text-mint-700">{t("forgot.sent")}</p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <FormError message={error} />
          <Field label={t("field.email")}><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Button type="submit" className="w-full" loading={busy}>{t("forgot.submit")}</Button>
        </form>
      )}
    </AuthCard>
  );
}