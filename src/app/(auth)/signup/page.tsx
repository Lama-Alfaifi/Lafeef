"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthCard } from "@/components/features/AuthCard";
import { EmailVerificationGate } from "@/components/features/EmailVerificationGate";
import { clientEmailPolicy, emailDomain } from "@/lib/auth/emailPolicy";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input } from "@/components/ui/Field";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { useAuth } from "@/lib/auth/AuthProvider";
import { toUserMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ROLE_HOME } from "@/utils/constants";

export default function SignUpPage() {
  const { signUp, user, profile, loading, emailEligibility } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "", universityId: "", interests: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    if (!loading && user && profile && emailEligibility.ok) router.replace(ROLE_HOME[profile.role]);
  }, [loading, user, profile, emailEligibility, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (form.name.trim().length < 2) return setError(t("signup.errName"));
    if (form.password.length < 8) return setError(t("signup.errPasswordShort"));
    if (form.password !== form.confirm) return setError(t("signup.errMismatch"));
    const domains = clientEmailPolicy().allowedDomains;
    if (domains.length > 0 && !domains.includes(emailDomain(form.email) ?? "")) {
      return setError(t("signup.errDomain"));
    }
    setBusy(true);
    try {
      await signUp({
        name: form.name, email: form.email, password: form.password, universityId: form.universityId,
        // Both the Latin comma and the Arabic comma separate interests.
        interests: form.interests.split(/[,،]/).map((s) => s.trim()).filter(Boolean),
      });
    } catch (err) {
      console.error("Sign-up failed", err);
      setError(toUserMessage(err));
      setBusy(false);
    }
  }

  if (!loading && user && profile && !emailEligibility.ok) return <EmailVerificationGate />;

  return (
    <AuthCard
      title={t("signup.title")}
      subtitle={t("signup.subtitle")}
      footer={<>{t("signup.already")} <Link className="font-bold text-pine-700 underline-offset-4 hover:underline" href="/login">{t("common.login")}</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <FormError message={error} />
        <Field label={t("field.fullName")}><Input required autoComplete="name" value={form.name} onChange={set("name")} /></Field>
        <Field label={t("field.universityEmail")}><Input type="email" required autoComplete="email" value={form.email} onChange={set("email")} /></Field>
        <Field label={t("field.password")} hint={t("field.passwordHint")}><PasswordInput label={t("field.password")} required autoComplete="new-password" value={form.password} onChange={set("password")} /></Field>
        <Field label={t("field.confirmPassword")}><PasswordInput label={t("field.confirmPassword")} required autoComplete="new-password" value={form.confirm} onChange={set("confirm")} /></Field>
        <Field label={t("field.universityId")} hint={t("field.optional")}><Input value={form.universityId} onChange={set("universityId")} /></Field>
        <Field label={t("field.interests")} hint={t("field.interestsHint")}><Input value={form.interests} onChange={set("interests")} /></Field>
        <Button type="submit" className="w-full" loading={busy}>{t("common.signup")}</Button>
      </form>
    </AuthCard>
  );
}