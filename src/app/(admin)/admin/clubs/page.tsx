"use client";

import { useMemo, useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { AssignPresidentModal } from "@/components/features/admin/AssignPresidentModal";
import { ClubForm, type ClubFormValues } from "@/components/features/ClubForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataTable } from "@/components/ui/DataTable";
import { Dropdown } from "@/components/ui/Dropdown";
import { Select } from "@/components/ui/Field";
import { FilterBar } from "@/components/ui/FilterBar";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { usePagination } from "@/hooks/usePagination";
import { errorMessage } from "@/lib/api";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { assignPresident, listAllAssignments } from "@/services/assignments";
import { listCategories } from "@/services/categories";
import { createClub, listClubs, setClubStatus, updateClub } from "@/services/clubs";
import { listUsers } from "@/services/users";
import type { Club } from "@/types";
import { CategoryMotif, ClubIdentityMark } from "@/components/features/VisualIndex";

export default function AdminClubsPage() {
  const { t, locale } = useI18n();
  const { toast } = useToast();
  const { data, loading, error, reload } = useAsync(async () => {
    const [clubs, categories, users, assignments] = await Promise.all([listClubs(), listCategories(), listUsers(), listAllAssignments()]);
    return { clubs, categories, users, assignments };
  }, []);
  const [modal, setModal] = useState<"create" | Club | null>(null);
  const [assigning, setAssigning] = useState<Club | null>(null);
  const [assignee, setAssignee] = useState("");
  const [toggle, setToggle] = useState<Club | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  const students = (data?.users ?? []).filter((u) => u.role === "student");
  const userName = new Map((data?.users ?? []).map((u) => [u.uid, u.name]));
  const catName = new Map((data?.categories ?? []).map((c) => [c.id, c.name]));
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (data?.clubs ?? []).filter(
      (c) => (!statusFilter || c.status === statusFilter) && (!categoryFilter || c.categoryId === categoryFilter) && (!term || c.name.toLowerCase().includes(term)),
    );
  }, [data, query, statusFilter, categoryFilter]);
  const pager = usePagination(filtered, 10);
  const filtering = query.trim() !== "" || statusFilter !== "" || categoryFilter !== "";

  async function save(values: ClubFormValues, presidentId?: string) {
    if (modal === "create") {
      // One server call: the club and its nomination are created together, or not at all.
      await createClub(values, presidentId);
      toast(presidentId ? t("acl.createdWithPresident") : t("acl.created"), "success");
    } else if (modal) {
      await updateClub(modal.id, values);
      toast(t("acl.updated"), "success");
    }
    setModal(null);
    reload();
  }

  async function nominate() {
    if (!assigning || !assignee) return;
    setBusy(true);
    try {
      await assignPresident(assigning.id, assignee);
      toast(t("acl.requestSent"), "success");
      setAssigning(null);
      setAssignee("");
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  async function flip() {
    if (!toggle) return;
    setBusy(true);
    try {
      await setClubStatus(toggle.id, toggle.status === "active" ? "inactive" : "active");
      toast(t("acl.statusUpdated"), "success");
      setToggle(null);
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title={t("acl.title")} description={t("acl.desc")} actions={<Button onClick={() => setModal("create")}>{t("acl.create")}</Button>} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        <FilterBar label={t("ui.filters")}>
          <SearchInput value={query} onChange={setQuery} label={t("acl.search")} placeholder={t("acl.searchPh")} />
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label={t("acl.filterStatus")}>
            <option value="">{t("acl.allStatuses")}</option>
            <option value="active">{t("status.active")}</option>
            <option value="inactive">{t("status.inactive")}</option>
          </Select>
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label={t("acl.filterCategory")}>
            <option value="">{t("acl.allCategories")}</option>
            {data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </FilterBar>
        <p className="mb-3 flex flex-wrap items-center gap-2 text-sm tabular-nums text-muted" aria-live="polite">
          {pluralize(locale, filtered.length, PLURALS.clubs)}
          {filtering && <Button variant="ghost" size="sm" className="ms-2" onClick={() => { setQuery(""); setStatusFilter(""); setCategoryFilter(""); }}>{t("acl.clear")}</Button>}
        </p>
        <DataTable
          rows={pager.items} rowKey={(c) => c.id}
          emptyTitle={filtering ? t("acl.emptyFiltered") : t("acl.empty")}
          emptyDescription={filtering ? t("acl.emptyFilteredDesc") : t("acl.emptyDesc")}
          caption={t("acl.title")}
          emptyVariant={filtering ? "no-results" : "no-data"}
          columns={[
            { header: t("acl.col.club"), cell: (c) => <div className="flex items-center gap-3"><ClubIdentityMark name={c.name} logoUrl={c.logoUrl} size="sm" /><div className="min-w-0"><p dir="auto" className="break-words font-medium">{c.name}</p><p className="mt-1 flex items-center gap-2 text-xs text-muted"><CategoryMotif seed={catName.get(c.categoryId) ?? c.name} className="h-4 w-8" /><span dir="auto">{catName.get(c.categoryId) ?? "—"}</span></p></div></div> },
            { header: t("col.status"), cell: (c) => <StatusBadge status={c.status} /> },
            { header: t("acl.col.president"), cell: (c) => {
              const pending = data!.assignments.find((a) => a.clubId === c.id && a.status === "pending");
              return c.presidentId
                ? <span dir="auto">{userName.get(c.presidentId) ?? t("acl.assigned")}</span>
                : pending
                  ? <Badge tone="yellow">{t("acl.waitingFor", { name: userName.get(pending.userId) ?? t("ad.unknownUser") })}</Badge>
                  : <span className="text-muted">{t("acl.none")}</span>;
            } },
            { header: t("acl.col.actions"), cell: (c) => (
              <Dropdown
                label={t("acl.actionsFor", { name: c.name })}
                trigger={<span className={buttonClass("secondary", "sm")}>{t("acl.actions")}</span>}
                items={[
                  { label: t("acl.edit"), onSelect: () => setModal(c) },
                  { label: c.presidentId ? t("acl.changePresident") : t("acl.assignPresident"), onSelect: () => setAssigning(c) },
                  { label: c.status === "active" ? t("acl.deactivate") : t("acl.activate"), onSelect: () => setToggle(c), danger: c.status === "active" },
                ]}
              />
            ) },
          ]}
        />
        <Pagination page={pager.page} pageCount={pager.pageCount} onChange={pager.setPage} label={t("acl.pages")} />
      </AsyncView>

      <Modal open={modal !== null} onClose={() => setModal(null)} title={modal === "create" ? t("acl.create") : t("acl.edit")}>
        {modal !== null && (
          <ClubForm
            mode="admin" categories={data?.categories ?? []} initial={modal === "create" ? undefined : modal}
            presidentCandidates={modal === "create" ? students : undefined} submitLabel={modal === "create" ? t("acl.create") : t("common.save")} onSubmit={save}
          />
        )}
      </Modal>

      <AssignPresidentModal
        clubName={assigning?.name ?? null} students={students} assignee={assignee} busy={busy}
        onAssignee={setAssignee} onCancel={() => setAssigning(null)} onConfirm={nominate}
      />

      <ConfirmDialog
        open={!!toggle} danger={toggle?.status === "active"} loading={busy} onCancel={() => setToggle(null)} onConfirm={flip}
        title={toggle?.status === "active" ? t("acl.confirmDeactivate") : t("acl.confirmActivate")}
        message={toggle?.status === "active" ? t("acl.confirmDeactivateMsg") : t("acl.confirmActivateMsg")}
      />
    </>
  );
}