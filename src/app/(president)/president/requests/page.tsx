"use client";

import { useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { ClubGate } from "@/components/features/ClubGate";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { usePagination } from "@/hooks/usePagination";
import { errorMessage } from "@/lib/api";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { decideMembership, listMemberRows } from "@/services/memberships";
import { formatDate } from "@/utils/format";

export default function RequestsPage() {
  return <ClubGate>{(club) => <Requests clubId={club.id} />}</ClubGate>;
}

function Requests({ clubId }: { clubId: string }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const { data, loading, error, reload } = useAsync(() => listMemberRows(clubId), [clubId]);
  const [busy, setBusy] = useState<string | null>(null);
  const pending = (data ?? []).filter((m) => m.status === "pending");
  const pager = usePagination(pending, 10);

  async function decide(userId: string, name: string, decision: "approved" | "rejected") {
    setBusy(userId);
    try {
      await decideMembership(clubId, userId, decision);
      toast(t(decision === "approved" ? "req.approved" : "req.rejected", { name }), "success");
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader title={t("nav.membershipRequests")} description={t("req.desc", { n: pending.length })} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        <DataTable
          rows={pager.items} rowKey={(m) => m.userId} emptyTitle={t("req.empty.title")} emptyDescription={t("req.empty.desc")}
          columns={[
            { header: t("req.col.student"), cell: (m) => <span dir="auto" className="font-medium">{m.name}</span> },
            { header: t("prof.uniId"), cell: (m) => <span dir="ltr">{m.universityId ?? "—"}</span> },
            { header: t("col.requested"), cell: (m) => formatDate(m.requestedAt) },
            { header: t("it.col.actions"), cell: (m) => (
              <div className="flex gap-2">
                <Button size="sm" loading={busy === m.userId} onClick={() => decide(m.userId, m.name, "approved")} aria-label={t("req.acceptAria", { name: m.name })}>{t("req.accept")}</Button>
                <Button size="sm" variant="secondary" disabled={busy === m.userId} onClick={() => decide(m.userId, m.name, "rejected")} aria-label={t("req.rejectAria", { name: m.name })}>{t("req.reject")}</Button>
              </div>
            ) },
          ]}
        />
        <Pagination page={pager.page} pageCount={pager.pageCount} onChange={pager.setPage} label={t("req.pages")} />
      </AsyncView>
    </>
  );
}