"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { errorMessage } from "@/lib/api";
import { downloadWorkbook } from "@/lib/export/excel";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { listClubInsights, listClubRecommendations } from "@/services/insights";
import type { WeeklyAnalytics } from "@/types";
import { buildClubReport, type AttendanceLike } from "@/utils/exportReport";

export function ExportReportButton({
  clubId, clubName, analytics, attendance,
}: { clubId: string; clubName: string; analytics: WeeklyAnalytics[]; attendance?: AttendanceLike | null }) {
  const { t, locale } = useI18n();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const [insights, recs] = await Promise.all([listClubInsights(clubId), listClubRecommendations(clubId)]);
      const sheets = buildClubReport({ clubName, analytics, insights, recs, attendance }, t);
      const week = analytics.at(-1)?.weekId ?? "report";
      await downloadWorkbook(`lafeef-${week}.xlsx`, sheets, locale === "ar");
      toast(t("xl.done"), "success");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return <Button variant="secondary" size="sm" loading={busy} onClick={run}>{busy ? t("xl.preparing") : t("xl.button")}</Button>;
}