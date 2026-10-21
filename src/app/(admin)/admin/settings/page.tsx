"use client";

import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { useAsync } from "@/hooks/useAsync";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { listAllAssignments } from "@/services/assignments";
import { listClubs } from "@/services/clubs";
import { listUsers } from "@/services/users";
import { formatDate } from "@/utils/format";

function Code({ children }: { children: React.ReactNode }) {
  return <code dir="ltr" className="rounded bg-mist-100 px-1">{children}</code>;
}

export default function AdminSettingsPage() {
  const { t } = useI18n();
  const { data, loading, error, reload } = useAsync(async () => {
    const [assignments, clubs, users] = await Promise.all([listAllAssignments(), listClubs(), listUsers()]);
    return { assignments: assignments.sort((a, b) => b.createdAt - a.createdAt), clubs: new Map(clubs.map((c) => [c.id, c.name])), users: new Map(users.map((u) => [u.uid, u.name])) };
  }, []);

  return (
    <>
      <PageHeader title={t("as.title")} description={t("as.desc")} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        <h2 className="mb-2 font-semibold">{t("as.assignments")}</h2>
        <DataTable
          rows={data?.assignments ?? []} rowKey={(a) => a.id} emptyTitle={t("as.empty")}
          columns={[
            { header: t("as.col.club"), cell: (a) => <span dir="auto">{data!.clubs.get(a.clubId) ?? t("ad.unknown")}</span> },
            { header: t("as.col.nominee"), cell: (a) => <span dir="auto">{data!.users.get(a.userId) ?? t("ad.unknown")}</span> },
            { header: t("as.col.status"), cell: (a) => <StatusBadge status={a.status} /> },
            { header: t("as.col.sent"), cell: (a) => formatDate(a.createdAt) },
          ]}
        />
      </AsyncView>
      <Card className="mt-8 max-w-2xl space-y-2 text-sm text-ink-700">
        <h2 className="font-semibold text-ink-900">{t("as.notes")}</h2>
        <p>{t("as.n1.pre")}<Code>vercel.json</Code>{t("as.n1.post")}</p>
        <p>{t("as.n2.pre")}<Code>MIN_RESPONSES_THRESHOLD</Code>{t("as.n2.post")}</p>
        <p>{t("as.n3.pre")}<Code>node --env-file=.env.local scripts/set-admin.mjs email</Code>{t("as.n3.post")}</p>
      </Card>
    </>
  );
}