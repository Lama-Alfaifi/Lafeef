"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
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
    <Card className="mb-6">
      <h2 className="text-lg font-bold">{t("lang.title")}</h2>
      <p className="mt-1 text-sm text-ink-700">{t("lang.desc")}</p>
      <div className="mt-4 space-y-3">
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
    </Card>
  );
}