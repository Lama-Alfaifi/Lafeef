"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/States";
import { useAsync } from "@/hooks/useAsync";
import { roundHours } from "@/lib/achievements/hours";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { loadAchievements } from "@/services/achievements";
import { formatDate } from "@/utils/format";

/** Hides everything but the certificate when printing, whatever the surrounding layout is. */
const PRINT_CSS = `
@page { size: A4 landscape; margin: 12mm; }
@media print {
  html, body { background: #fff !important; background-image: none !important; }
  body * { visibility: hidden !important; }
  #certificate, #certificate * { visibility: visible !important; }
  #certificate { position: absolute; inset: 0; margin: 0 !important; max-width: none !important; border-radius: 0 !important; box-shadow: none !important; }
}`;

export default function CertificatePage() {
  const { t, formatNumber } = useI18n();
  const { user, profile } = useAuth();
  const uid = user!.uid;
  const { data, loading, error, reload } = useAsync(() => loadAchievements(uid), [uid]);
  const [clubId, setClubId] = useState("");

  const rows = useMemo(() => (data?.perClub ?? []).filter((c) => c.hours > 0 && (!clubId || c.clubId === clubId)), [data, clubId]);
  const hours = roundHours(rows.reduce((s, r) => s + r.hours, 0));
  const name = profile?.name ?? "";
  const universityId = profile?.universityId;

  return (
    <>
      <style>{PRINT_CSS}</style>
      <PageHeader
        title={t("nav.certificate")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/achievements" className="text-sm font-medium text-brand-600 hover:underline">{t("cert.back")}</Link>
            {hours > 0 && <Button onClick={() => window.print()}>{t("cert.print")}</Button>}
          </div>
        }
      />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {data && (data.stats.hours === 0 ? (
          <EmptyState title={t("ach.hoursEmpty.title")} description={t("ach.hoursEmpty.desc")} />
        ) : (
          <div className="space-y-4">
            <div className="max-w-xs">
              <Select value={clubId} onChange={(e) => setClubId(e.target.value)} aria-label={t("cert.scope")}>
                <option value="">{t("cert.allClubs")}</option>
                {data.perClub.filter((c) => c.hours > 0).map((c) => <option key={c.clubId} value={c.clubId}>{data.clubNames.get(c.clubId) ?? t("ach.unknownClub")}</option>)}
              </Select>
            </div>

            <div id="certificate" className="mx-auto max-w-3xl rounded-2xl border-4 border-double border-brand-300 bg-white p-8 text-center shadow-card">
              <p className="text-sm font-semibold uppercase tracking-widest text-brand-600">Lafeef · لفيف</p>
              <h2 className="mt-3 text-3xl font-bold text-ink-900">{t("cert.title")}</h2>
              <p className="mt-6 text-sm text-slate-500">{t("cert.awardedTo")}</p>
              <p dir="auto" className="mt-1 text-2xl font-semibold text-ink-900">{name}</p>
              {universityId && <p className="mt-1 text-sm text-slate-500">{t("cert.uniId")}: <span dir="ltr">{universityId}</span></p>}

              <div className="mx-auto mt-6 max-w-xs rounded-xl bg-brand-50 px-4 py-3">
                <p className="text-sm text-ink-700">{t("cert.totalHours")}</p>
                <p className="text-4xl font-bold text-brand-700">{formatNumber(hours)}</p>
              </div>

              <table className="mx-auto mt-6 w-full max-w-md text-sm">
                <thead>
                  <tr className="border-b border-brand-100 text-slate-500">
                    <th className="py-2 text-start font-medium">{t("ach.col.club")}</th>
                    <th className="py-2 text-end font-medium">{t("ach.col.events")}</th>
                    <th className="py-2 text-end font-medium">{t("ach.col.hours")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.clubId} className="border-b border-brand-50">
                      <td dir="auto" className="py-2 text-start">{data.clubNames.get(r.clubId) ?? t("ach.unknownClub")}</td>
                      <td className="py-2 text-end">{formatNumber(r.events)}</td>
                      <td className="py-2 text-end font-medium">{formatNumber(r.hours)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-10 flex items-end justify-between gap-6 text-sm text-ink-700">
                <p>{t("cert.issued", { date: formatDate(Date.now()) })}</p>
                <div className="w-56 border-t border-ink-700 pt-1 text-center text-xs">{t("cert.signature")}</div>
              </div>
              <p className="mt-6 text-xs text-slate-400">{t("cert.generated")}</p>
            </div>
          </div>
        ))}
      </AsyncView>
    </>
  );
}