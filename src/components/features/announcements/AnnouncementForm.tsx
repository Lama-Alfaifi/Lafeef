"use client";

import { Button } from "@/components/ui/Button";
import { Field, FormError, Input, Textarea } from "@/components/ui/Field";
import { SectionCard } from "@/components/ui/Section";
import { useI18n } from "@/lib/i18n/I18nProvider";

export interface AnnouncementFormValues {
  title: string;
  body: string;
  pinned: boolean;
}

/** Presentational composer; validation/posting stay in AnnouncementsManager. */
export function AnnouncementForm({
  values, error, busy, onChange, onSubmit,
}: {
  values: AnnouncementFormValues;
  error: string | null;
  busy: boolean;
  onChange: (values: AnnouncementFormValues) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const { t } = useI18n();
  const set = (patch: Partial<AnnouncementFormValues>) => onChange({ ...values, ...patch });
  return (
    <SectionCard title={t("ann.post")} className="mb-6">
      <form onSubmit={onSubmit} className="space-y-4">
        <FormError message={error} />
        <Field label={t("it.f.title")}>
          <Input dir="auto" value={values.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} required />
        </Field>
        <Field label={t("ann.f.body")}>
          <Textarea dir="auto" value={values.body} maxLength={2000} onChange={(e) => set({ body: e.target.value })} required />
        </Field>
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-ink-800">
          <input
            type="checkbox"
            checked={values.pinned}
            onChange={(e) => set({ pinned: e.target.checked })}
            className="h-5 w-5 shrink-0 rounded border-line accent-pine-700"
          />
          {t("ann.pin")}
        </label>
        <div className="flex justify-end">
          <Button type="submit" loading={busy}>{t("ann.post")}</Button>
        </div>
      </form>
    </SectionCard>
  );
}
