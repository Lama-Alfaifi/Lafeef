"use client";

import { useMemo, useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { DataTable } from "@/components/ui/DataTable";
import { Select } from "@/components/ui/Field";
import { FilterBar } from "@/components/ui/FilterBar";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { useAsync } from "@/hooks/useAsync";
import { usePagination } from "@/hooks/usePagination";
import type { MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { listUsers, setAdminRole } from "@/services/users";
import { formatDate } from "@/utils/format";

const ROLE_KEY: Record<string, MessageKey> = {
  student: "au.role.student",
  president: "au.role.president",
  admin: "au.role.admin",
};

export default function AdminUsersPage() {
  const { t } = useI18n();
  const { data, loading, error, reload } = useAsync(listUsers, []);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const { toast } = useToast();
  const { user } = useAuth();

  async function toggleAdmin(uid: string, makeAdmin: boolean) {
    setBusyId(uid);
    try {
      await setAdminRole(uid, makeAdmin);
      toast(t("au.adminUpdated"), "success");
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusyId(null);
    }
  }

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data ?? []).filter((u) => (!role || u.role === role) && (!term || `${u.name} ${u.email} ${u.universityId ?? ""}`.toLowerCase().includes(term)));
  }, [data, q, role]);
  const pager = usePagination(rows, 10);

  return (
    <>
      <PageHeader eyebrow={t("role.admin")} title={t("au.title")} description={t("au.desc")} />
      <FilterBar label={t("ui.filters")}>
        <SearchInput value={q} onChange={setQ} label={t("au.search")} placeholder={t("au.searchPh")} />
        <Select value={role} onChange={(e) => setRole(e.target.value)} aria-label={t("au.filterRole")}>
          <option value="">{t("au.allRoles")}</option>
          <option value="student">{t("au.roles.student")}</option>
          <option value="president">{t("au.roles.president")}</option>
          <option value="admin">{t("au.roles.admin")}</option>
        </Select>
      </FilterBar>
      <AsyncView loading={loading} error={error} onRetry={reload}>
        <p className="mb-3 text-sm tabular-nums text-muted" aria-live="polite">{t("au.count", { n: rows.length })}</p>
        <DataTable
          rows={pager.items} rowKey={(u) => u.uid} caption={t("au.title")} emptyVariant={q.trim() !== "" || role !== "" ? "no-results" : "no-data"} emptyTitle={t("au.empty")} emptyDescription={t("au.emptyDesc")}
          columns={[
            { header: t("au.col.name"), cell: (u) => <div className="flex items-center gap-3"><Avatar name={u.name} src={u.photoURL} size="sm" /><span dir="auto" className="break-words font-medium">{u.name}</span></div> },
            { header: t("au.col.email"), cell: (u) => <span dir="ltr" className="break-all">{u.email}</span> },
            { header: t("au.col.uniId"), cell: (u) => <span dir="ltr" className="tabular-nums">{u.universityId ?? "—"}</span> },
            { header: t("au.col.role"), cell: (u) => <Badge tone={u.role === "admin" ? "red" : u.role === "president" ? "blue" : "gray"}>{ROLE_KEY[u.role] ? t(ROLE_KEY[u.role]!) : u.role}</Badge> },
            { header: t("au.col.joined"), cell: (u) => formatDate(u.createdAt) },
            {
              header: t("au.col.actions"),
              cell: (u) => u.uid === user?.uid ? null : (
                <Button size="sm" variant="secondary" loading={busyId === u.uid} onClick={() => toggleAdmin(u.uid, u.role !== "admin")}>
                  {u.role === "admin" ? t("au.revokeAdmin") : t("au.makeAdmin")}
                </Button>
              ),
            },
          ]}
        />
        <Pagination page={pager.page} pageCount={pager.pageCount} onChange={pager.setPage} label={t("au.pages")} />
      </AsyncView>
    </>
  );
}