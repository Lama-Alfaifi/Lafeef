"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, FormError, Input } from "@/components/ui/Field";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/lib/auth/AuthProvider";
import { toUserMessage } from "@/lib/errors";
import type { MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { updateOwnProfile } from "@/services/users";

const ROLE_KEY: Record<"student" | "president" | "admin", MessageKey> = {
  student: "role.student",
  president: "role.president",
  admin: "prof.role.admin",
};

export function ProfileView() {
  const { t } = useI18n();
  const { profile } = useAuth();
  const { toast } = useToast();
  const [name, setName] = useState(profile?.name ?? "");
  const [universityId, setUniversityId] = useState(profile?.universityId ?? "");
  const [interests, setInterests] = useState((profile?.interests ?? []).join(", "));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!profile) return null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) return setError(t("prof.nameErr"));
    setBusy(true);
    try {
      await updateOwnProfile(profile!.uid, {
        name: name.trim(), universityId: universityId.trim() || undefined,
        interests: interests.split(/[,،]/).map((s) => s.trim()).filter(Boolean),
      });
      toast(t("prof.saved"), "success");
    } catch (err) {
      setError(toUserMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title={t("prof.title")} />
      <div className="grid items-start gap-4 lg:grid-cols-[320px_1fr]">
      <Card className="rounded-arch text-center">
        <div className="flex flex-col items-center gap-3">
          <Avatar name={profile.name} src={profile.photoURL} size="lg" />
          <div className="min-w-0">
            <p dir="auto" title={profile.name} className="break-words text-lg font-bold text-ink-900">{profile.name}</p>
            <p className="break-all text-sm text-muted" dir="ltr">{profile.email}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              <Badge tone="blue">{t(ROLE_KEY[profile.role])}</Badge>
              {profile.interests.map((i) => <Badge key={i}>{i}</Badge>)}
            </div>
          </div>
        </div>
      </Card>
      <Card>
        <form onSubmit={save} className="space-y-4">
          <FormError message={error} />
          <Field label={t("prof.fullName")}><Input dir="auto" value={name} onChange={(e) => setName(e.target.value)} required /></Field>
          <Field label={t("prof.uniId")}><Input dir="ltr" value={universityId} onChange={(e) => setUniversityId(e.target.value)} /></Field>
          <Field label={t("prof.interests")} hint={t("prof.interestsHint")}><Input dir="auto" value={interests} onChange={(e) => setInterests(e.target.value)} /></Field>
          <div className="border-t border-line pt-4">
            <Button type="submit" loading={busy}>{t("prof.save")}</Button>
          </div>
        </form>
      </Card>
      </div>
    </>
  );
}