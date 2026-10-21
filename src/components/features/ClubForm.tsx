"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { toUserMessage } from "@/lib/errors";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Field";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { Category, Club, ClubStatus, UserProfile } from "@/types";
import { isSafeUrl, parseSocialLinks, socialLinksToText } from "@/utils/links";
import type { ClubInput } from "@/services/clubs";

export type ClubFormValues = Pick<ClubInput, "name" | "categoryId" | "description" | "mission" | "goals" | "logoUrl" | "coverUrl" | "contact" | "socialLinks" | "location" | "status">;

/**
 * mode "admin": every field (+ optional president nomination on create).
 * mode "president": only the fields Firestore rules let a president change.
 */
export function ClubForm({
  mode, initial, categories, presidentCandidates, submitLabel, onSubmit,
}: {
  mode: "admin" | "president";
  initial?: Club;
  categories: Category[];
  presidentCandidates?: UserProfile[];
  submitLabel?: string;
  onSubmit: (values: ClubFormValues, presidentUserId?: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const [f, setF] = useState({
    name: initial?.name ?? "",
    categoryId: initial?.categoryId ?? categories[0]?.id ?? "",
    description: initial?.description ?? "",
    mission: initial?.mission ?? "",
    goals: (initial?.goals ?? []).join("\n"),
    logoUrl: initial?.logoUrl ?? "",
    coverUrl: initial?.coverUrl ?? "",
    email: initial?.contact.email ?? "",
    phone: initial?.contact.phone ?? "",
    location: initial?.location ?? "",
    social: socialLinksToText(initial?.socialLinks ?? []),
    status: (initial?.status ?? "active") as ClubStatus,
    president: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((s) => ({ ...s, [k]: e.target.value }));
  const admin = mode === "admin";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (admin && f.name.trim().length < 3) return setError(t("cf.errName"));
    if (admin && !f.categoryId) return setError(t("cf.errCategory"));
    if (f.description.trim().length < 10) return setError(t("cf.errDesc"));
    for (const [label, url] of [[t("cf.logo"), f.logoUrl], [t("cf.cover"), f.coverUrl]] as const)
      if (url && !isSafeUrl(url)) return setError(t("cf.errUrl", { label }));
    setBusy(true);
    try {
      await onSubmit(
        {
          name: f.name.trim(), categoryId: f.categoryId, description: f.description.trim(), mission: f.mission.trim(),
          goals: f.goals.split("\n").map((g) => g.trim()).filter(Boolean),
          logoUrl: f.logoUrl.trim(), coverUrl: f.coverUrl.trim(),
          contact: { ...(f.email.trim() && { email: f.email.trim() }), ...(f.phone.trim() && { phone: f.phone.trim() }) },
          socialLinks: parseSocialLinks(f.social), location: f.location.trim(), status: f.status,
        },
        f.president || undefined,
      );
    } catch (err) {
      setError(toUserMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <FormError message={error} />
      {admin && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("cf.f.name")}><Input dir="auto" value={f.name} onChange={set("name")} required /></Field>
          <Field label={t("cf.f.category")} hint={categories.length === 0 ? t("cf.catHint") : undefined}>
            <Select value={f.categoryId} onChange={set("categoryId")} required>
              {categories.length === 0 && <option value="">{t("cf.noCats")}</option>}
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        </div>
      )}
      <Field label={t("cf.f.description")}><Textarea dir="auto" value={f.description} onChange={set("description")} required /></Field>
      <Field label={t("cf.f.mission")}><Textarea dir="auto" rows={2} value={f.mission} onChange={set("mission")} /></Field>
      <Field label={t("cf.f.goals")} hint={t("cf.goalsHint")}><Textarea dir="auto" rows={3} value={f.goals} onChange={set("goals")} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("cf.f.logo")}><Input dir="ltr" value={f.logoUrl} onChange={set("logoUrl")} placeholder="https://…" /></Field>
        <Field label={t("cf.f.cover")}><Input dir="ltr" value={f.coverUrl} onChange={set("coverUrl")} placeholder="https://…" /></Field>
        <Field label={t("cf.f.email")}><Input dir="ltr" type="email" value={f.email} onChange={set("email")} /></Field>
        <Field label={t("cf.f.phone")}><Input dir="ltr" value={f.phone} onChange={set("phone")} /></Field>
        <Field label={t("it.f.location")}><Input dir="auto" value={f.location} onChange={set("location")} /></Field>
        {admin && (
          <Field label={t("col.status")}>
            <Select value={f.status} onChange={set("status")}><option value="active">{t("status.active")}</option><option value="inactive">{t("status.inactive")}</option></Select>
          </Field>
        )}
      </div>
      <Field label={t("cf.f.social")} hint={t("cf.socialHint")}><Textarea dir="ltr" rows={2} value={f.social} onChange={set("social")} /></Field>
      {admin && presidentCandidates && (
        <Field label={t("cf.f.president")} hint={t("cf.presidentHint")}>
          <Select value={f.president} onChange={set("president")}>
            <option value="">{t("cf.assignLater")}</option>
            {presidentCandidates.map((u) => <option key={u.uid} value={u.uid}>{u.name} — {u.email}</option>)}
          </Select>
        </Field>
      )}
      <Button type="submit" loading={busy}>{submitLabel ?? t("common.save")}</Button>
    </form>
  );
}