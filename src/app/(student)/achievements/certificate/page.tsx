"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button, buttonClass } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { LogoMark } from "@/components/ui/Logo";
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
            <Link href="/achievements" className={buttonClass("secondary", "sm")}>{t("cert.back")}</Link>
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

            <Alert tone="info">{t("cert.selfNote")}</Alert>
            <div id="certificate" className="mx-auto max-w-3xl border border-ink-900 bg-surface p-8 text-center outline outline-1 outline-offset-4 outline-line sm:p-12">
              <LogoMark className="mx-auto h-14 w-14" />
              <p className="eyebrow mt-3">Lafeef · لفيف</p>
              <h2 className="mt-2 text-display-sm text-ink-900">{t("cert.title")}</h2>
              <p className="mx-auto mt-3 max-w-md text-xs leading-relaxed text-muted">{t("cert.selfNote")}</p>
              <div className="ledger-rule mx-auto mt-6 max-w-md pb-4">
                <p className="text-sm text-muted">{t("cert.awardedTo")}</p>
                <p dir="auto" className="mt-1 break-words font-display text-4xl font-semibold text-ink-900">{name}</p>
                {universityId && <p className="mt-1 text-sm text-muted">{t("cert.uniId")}: <span dir="ltr">{universityId}</span></p>}
              </div>
              <div className="mx-auto mt-6 flex max-w-xs flex-col items-center border-y border-line px-4 py-5">
                <p className="text-sm font-semibold text-muted">{t("cert.totalHours")}</p>
                <p className="font-display text-6xl font-semibold leading-none tabular-nums text-ink-900">{formatNumber(hours)}</p>
              </div>

              <table className="mx-auto mt-6 w-full max-w-md text-sm">
                <thead>
                  <tr className="border-b-2 border-line text-xs text-muted">
                    <th className="py-2 text-start font-medium">{t("ach.col.club")}</th>
                    <th className="py-2 text-end font-medium">{t("ach.col.events")}</th>
                    <th className="py-2 text-end font-medium">{t("ach.col.hours")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.clubId} className="border-b border-line">
                      <td dir="auto" className="py-2 text-start">{data.clubNames.get(r.clubId) ?? t("ach.unknownClub")}</td>
                      <td className="py-2 text-end">{formatNumber(r.events)}</td>
                      <td className="py-2 text-end font-medium">{formatNumber(r.hours)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-10 flex items-end justify-between gap-6 text-sm text-ink-700">
                <p>{t("cert.issued", { date: formatDate(Date.now()) })}</p>
                <div className="w-56 border-t border-line pt-1.5 text-center text-xs text-muted">{t("cert.signature")}</div>
              </div>
              <p className="mt-6 text-xs text-muted">{t("cert.generated")}</p>
            </div>
          </div>
        ))}
      </AsyncView>
    </>
  );
}