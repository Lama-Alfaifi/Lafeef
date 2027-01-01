"use client";

import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/ui/Badge";
import { StatCard, StatGrid } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { listMyResponses } from "@/services/assessments";
import { listClubs } from "@/services/clubs";
import { listMyMemberships } from "@/services/memberships";
import { formatDate } from "@/utils/format";

type Row = { id: string; when: number; club: string | null; kind: "membership" | "assessment"; status?: string };

export default function MyActivityPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const uid = user!.uid;
  const { data, loading, error, reload } = useAsync(async () => {
    const [memberships, responses, clubs] = await Promise.all([listMyMemberships(uid), listMyResponses(uid), listClubs()]);
    const name = new Map(clubs.map((c) => [c.id, c.name]));
    const rows: Row[] = [
      ...memberships.map((m): Row => ({ id: `m-${m.id}`, when: m.approvedAt ?? m.requestedAt, club: name.get(m.clubId) ?? null, kind: "membership", status: m.status })),
      ...responses.map((r): Row => ({ id: `r-${r.id}`, when: r.submittedAt, club: name.get(r.clubId) ?? null, kind: "assessment" })),
    ].sort((a, b) => b.when - a.when);
    return { rows, clubs: memberships.filter((m) => m.status === "approved").length, responses: responses.length };
  }, [uid]);

  return (
    <>
      <PageHeader title={t("act.title")} description={t("act.desc")} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        <StatGrid className="mb-6 lg:grid-cols-2">
          <StatCard label={t("act.stat.memberships")} value={data?.clubs ?? 0} />
          <StatCard label={t("act.stat.assessments")} value={data?.responses ?? 0} />
        </StatGrid>
        <DataTable
          caption={t("act.title")}
          rows={data?.rows ?? []} rowKey={(r) => r.id} emptyTitle={t("act.empty")}
          columns={[
            { header: t("col.date"), cell: (r) => formatDate(r.when) },
            { header: t("col.club"), cell: (r) => <span dir="auto">{r.club ?? t("club.unknown")}</span> },
            { header: t("act.col.activity"), cell: (r) => (r.kind === "membership" ? t("act.kind.membership") : t("act.kind.assessment")) },
            { header: t("col.status"), cell: (r) => (r.status ? <StatusBadge status={r.status} /> : null) },
          ]}
        />
      </AsyncView>
    </>
  );
}