"use client";

import Link from "next/link";
import { useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/ui/Badge";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataTable } from "@/components/ui/DataTable";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { listClubs } from "@/services/clubs";
import { listMyMemberships, withdraw } from "@/services/memberships";
import type { ClubMembership } from "@/types";
import { formatDate } from "@/utils/format";

export default function MyClubsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const uid = user!.uid;
  const { data, loading, error, reload } = useAsync(async () => {
    const [memberships, clubs] = await Promise.all([listMyMemberships(uid), listClubs()]);
    return { memberships, names: new Map(clubs.map((c) => [c.id, c.name])) };
  }, [uid]);
  const [target, setTarget] = useState<ClubMembership | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("all");

  async function remove() {
    if (!target) return;
    setBusy(true);
    try {
      await withdraw(target.clubId);
      toast(t("mc.updated"), "success");
      setTarget(null);
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title={t("mc.title")} description={t("mc.desc")} actions={<Link href="/clubs" className={buttonClass("secondary", "sm")}>{t("mc.exploreMore")}</Link>} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {(() => {
          const all = data?.memberships ?? [];
          const count = (s: string) => all.filter((m) => m.status === s).length;
          const rows = tab === "all" ? all : all.filter((m) => (tab === "closed" ? m.status === "rejected" || m.status === "removed" : m.status === tab));
          return (
            <>
              <div className="mb-4">
                <Tabs id="memberships" label={t("mc.filter")} value={tab} onChange={setTab} items={[
                  { value: "all", label: t("mc.tab.all"), count: all.length },
                  { value: "approved", label: t("mc.tab.joined"), count: count("approved") },
                  { value: "pending", label: t("mc.tab.pending"), count: count("pending") },
                  { value: "closed", label: t("mc.tab.closed"), count: count("rejected") + count("removed") },
                ]} />
              </div>
              <DataTable
                caption={t("mc.title")}
                rows={rows}
                rowKey={(m) => m.id}
                emptyTitle={t("mc.empty.title")}
                emptyDescription={t("mc.empty.desc")}
                columns={[
                  { header: t("col.club"), cell: (m) => <Link dir="auto" className="font-bold text-pine-700 underline-offset-4 hover:underline" href={`/clubs/${m.clubId}`}>{data?.names.get(m.clubId) ?? t("club.unknown")}</Link> },
                  { header: t("col.status"), cell: (m) => <StatusBadge status={m.status} /> },
                  { header: t("col.requested"), cell: (m) => formatDate(m.requestedAt) },
                  { header: "", cell: (m) => (m.status === "pending" || m.status === "approved") && (
                    <Button size="sm" variant="ghost" onClick={() => setTarget(m)}>{m.status === "pending" ? t("common.cancel") : t("mc.leave")}</Button>
                  ) },
                ]}
              />
            </>
          );
        })()}
      </AsyncView>
      <ConfirmDialog
        open={!!target} danger loading={busy} onCancel={() => setTarget(null)} onConfirm={remove}
        title={target?.status === "pending" ? t("mc.cancelReqTitle") : t("mc.leaveTitle")}
        message={target?.status === "pending" ? t("mc.cancelMsg") : t("mc.leaveMsg")}
      />
    </>
  );
}