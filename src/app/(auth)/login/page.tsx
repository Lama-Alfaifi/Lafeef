"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthCard } from "@/components/features/AuthCard";
import { EmailVerificationGate } from "@/components/features/EmailVerificationGate";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input } from "@/components/ui/Field";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { useAuth } from "@/lib/auth/AuthProvider";
import { toUserMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ROLE_HOME } from "@/utils/constants";

export default function LoginPage() {
  const { signIn, signOut, createMissingProfile, user, profile, profileError, loading, emailEligibility } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Redirect by role once the profile is known (admin → admin, president → president, student → home).
  useEffect(() => {
    if (!loading && user && profile && emailEligibility.ok) router.replace(ROLE_HOME[profile.role]);
  }, [loading, user, profile, emailEligibility, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signIn(email, password);
    } catch (err) {
      console.error("Sign-in failed", err);
      setError(toUserMessage(err));
      setBusy(false);
    }
  }

  async function repair() {
    setError(null);
    setBusy(true);
    try {
      await createMissingProfile();
    } catch (err) {
      console.error("Creating the profile failed", err);
      setError(toUserMessage(err));
    } finally {
      setBusy(false);
    }
  }

  // Signed in, but no readable profile: say so instead of leaving a silent, empty login form.
  if (!loading && user && !profile) {
    return (
      <AuthCard title={t("login.stepTitle")} subtitle={user.email ?? undefined}>
        <div className="space-y-4">
          <Alert tone="warning" title={profileError ? t("login.profileLoadFailed") : t("login.noProfile")}>
            {profileError ? t("login.profileLoadFailedBody") : t("login.noProfileBody")}
          </Alert>
          <FormError message={error} />
          {!profileError && <Button className="w-full" loading={busy} onClick={repair}>{t("login.createProfile")}</Button>}
          <Button className="w-full" variant="secondary" onClick={() => signOut()}>{t("common.logout")}</Button>
        </div>
      </AuthCard>
    );
  }

  if (!loading && user && profile && !emailEligibility.ok) return <EmailVerificationGate />;

  return (
    <AuthCard
      title={t("login.title")}
      subtitle={t("login.subtitle")}
      footer={<>{t("login.newHere")} <Link className="font-bold text-pine-700 underline-offset-4 hover:underline" href="/signup">{t("login.createAccount")}</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <FormError message={error} />
        <Field label={t("field.email")}><Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label={t("field.password")}><PasswordInput label={t("field.password")} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <div className="text-end text-sm"><Link className="font-semibold text-pine-700 underline-offset-4 hover:underline" href="/forgot-password">{t("login.forgot")}</Link></div>
        <Button type="submit" className="w-full" loading={busy}>{t("common.login")}</Button>
      </form>
    </AuthCard>
  );
}