"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { errorMessage } from "@/lib/api";
import { aggregateByWeek, latestPerClub } from "@/lib/analytics/university";
import { downloadWorkbook } from "@/lib/export/excel";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { Club, Insight, Recommendation, WeeklyAnalytics } from "@/types";
import { buildUniversityReport } from "@/utils/exportUniversity";

export function ExportUniversityButton({
  clubs, analytics, insights, recs,
}: { clubs: Club[]; analytics: WeeklyAnalytics[]; insights: Insight[]; recs: Recommendation[] }) {
  const { t, locale } = useI18n();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const weeks = aggregateByWeek(analytics);
      const sheets = buildUniversityReport({ clubs, analytics, latest: latestPerClub(analytics), weeks, insights, recs }, t);
      await downloadWorkbook(`lafeef-university-${weeks.at(-1)?.weekId ?? "report"}.xlsx`, sheets, locale === "ar");
      toast(t("xl.done"), "success");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return <Button variant="secondary" size="sm" loading={busy} onClick={run}>{busy ? t("xl.preparing") : t("xl.button")}</Button>;
}