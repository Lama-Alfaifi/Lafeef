"use client";

import { Button } from "@/components/ui/Button";
import { Field, FormError, Input, Textarea } from "@/components/ui/Field";
import { useI18n } from "@/lib/i18n/I18nProvider";

export interface ItemFormValues {
  title: string;
  description: string;
  date: string;
  location: string;
}

/** Presentational event/activity form; validation and saving stay in ItemsManager. */
export function ItemForm({
  isEvent, form, error, busy, onChange, onSubmit, onCancel,
}: {
  isEvent: boolean;
  form: ItemFormValues;
  error: string | null;
  busy: boolean;
  onChange: (form: ItemFormValues) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const set = (patch: Partial<ItemFormValues>) => onChange({ ...form, ...patch });
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormError message={error} />
      <Field label={t("it.f.title")}>
        <Input dir="auto" value={form.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} required />
      </Field>
      <Field label={t("it.f.description")}>
        <Textarea dir="auto" value={form.description} maxLength={2000} onChange={(e) => set({ description: e.target.value })} />
      </Field>
      <Field label={isEvent ? t("it.f.startsAt") : t("it.f.happenedOn")}>
        <Input type="datetime-local" value={form.date} onChange={(e) => set({ date: e.target.value })} required />
      </Field>
      {isEvent && (
        <Field label={t("it.f.location")}>
          <Input dir="auto" value={form.location} maxLength={200} onChange={(e) => set({ location: e.target.value })} />
        </Field>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>{t("common.cancel")}</Button>
        <Button type="submit" loading={busy}>{t("common.save")}</Button>
      </div>
    </form>
  );
}
