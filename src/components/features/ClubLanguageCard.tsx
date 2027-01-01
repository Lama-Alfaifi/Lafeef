"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { SectionCard } from "@/components/ui/Section";
import { Field, FormError, Select } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { parseAiLanguage, type AiLanguage } from "@/lib/ai/language";
import { toUserMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { setClubLanguage } from "@/services/clubLanguage";
import type { Club } from "@/types";

export function ClubLanguageCard({ club, onSaved }: { club: Club; onSaved: () => void }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [language, setLanguage] = useState<AiLanguage>(parseAiLanguage(club.language));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await setClubLanguage(club.id, language);
      toast(t("lang.saved"), "success");
      onSaved();
    } catch (e) {
      setError(toUserMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionCard title={t("lang.title")} description={t("lang.desc")}>
      <div className="space-y-3">
        <FormError message={error} />
        <Field label={t("common.language")}>
          <Select value={language} onChange={(e) => setLanguage(e.target.value as AiLanguage)}>
            <option value="en">English</option>
            <option value="ar">العربية (Arabic)</option>
          </Select>
        </Field>
        <div className="flex justify-end">
          <Button onClick={save} loading={busy} disabled={language === parseAiLanguage(club.language)}>{t("common.save")}</Button>
        </div>
      </div>
    </SectionCard>
  );
}