"use client";

import { useMemo, useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { ClubGate } from "@/components/features/ClubGate";
import { PageHeader } from "@/components/layout/PageHeader";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataTable } from "@/components/ui/DataTable";
import { Select } from "@/components/ui/Field";
import { FilterBar } from "@/components/ui/FilterBar";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { usePagination } from "@/hooks/usePagination";
import { errorMessage } from "@/lib/api";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { decideMembership, listMemberRows, type MemberRow } from "@/services/memberships";
import { formatDate } from "@/utils/format";
import { CountTicks } from "@/components/features/VisualIndex";
import { filterMembers, sortMembers, type MemberSort } from "@/utils/members";

export default function MembersPage() {
  return (
    <ClubGate>
      {(club) => <Members clubId={club.id} />}
    </ClubGate>
  );
}

function Members({ clubId }: { clubId: string }) {
  const { t, locale } = useI18n();
  const { toast } = useToast();
  const { data, loading, error, reload } = useAsync(() => listMemberRows(clubId), [clubId]);
  const [target, setTarget] = useState<MemberRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<MemberSort>("joined");

  const members = useMemo(() => (data ?? []).filter((m) => m.status === "approved"), [data]);
  const shown = useMemo(() => sortMembers(filterMembers(members, query), sort), [members, query, sort]);
  const pager = usePagination(shown, 10);

  async function remove() {
    if (!target) return;
    setBusy(true);
    try {
      await decideMembership(clubId, target.userId, "removed");
      toast(t("mem.removed", { name: target.name }), "success");
      setTarget(null);
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  const searching = query.trim() !== "";
  return (
    <>
      <PageHeader title={t("nav.members")} description={pluralize(locale, members.length, PLURALS.approvedMembers)} />
      <FilterBar label={t("ui.filters")}>
        <SearchInput value={query} onChange={setQuery} label={t("mem.searchLabel")} placeholder={t("mem.searchPh")} />
        <Select value={sort} onChange={(e) => setSort(e.target.value as MemberSort)} aria-label={t("mem.sortLabel")}>
          <option value="joined">{t("mem.sortJoined")}</option>
          <option value="name">{t("cl.sortName")}</option>
        </Select>
      </FilterBar>
      <AsyncView loading={loading} error={error} onRetry={reload}>
        <DataTable
          rows={pager.items} rowKey={(m) => m.userId}
          emptyTitle={searching ? t("mem.empty.search") : t("mem.empty.none")}
          emptyDescription={searching ? t("mem.empty.searchDesc") : t("mem.empty.noneDesc")}
          caption={t("nav.members")}
          emptyVariant={searching ? "no-results" : "no-data"}
          columns={[
            { header: t("mem.col.name"), cell: (m) => <span className="flex items-center gap-3"><Avatar name={m.name} /><span className="min-w-0"><span dir="auto" className="block break-words font-medium">{m.name}</span><CountTicks value={1} label={m.name} className="mt-1" /></span></span> },
            { header: t("prof.uniId"), cell: (m) => <span dir="ltr" className="tabular-nums">{m.universityId ?? "—"}</span> },
            { header: t("mem.col.joined"), cell: (m) => (m.approvedAt ? formatDate(m.approvedAt) : "—") },
            { header: t("it.col.actions"), cell: (m) => <Button size="sm" variant="ghost" onClick={() => setTarget(m)} aria-label={t("mem.removeAria", { name: m.name })}>{t("mem.remove")}</Button> },
          ]}
        />
        <Pagination page={pager.page} pageCount={pager.pageCount} onChange={pager.setPage} label={t("mem.pages")} />
      </AsyncView>
      <ConfirmDialog
        open={!!target} danger loading={busy}
        title={t("mem.removeTitle")} message={t("mem.removeMsg", { name: target?.name ?? "" })}
        confirmLabel={t("mem.remove")} onCancel={() => setTarget(null)} onConfirm={remove}
      />
    </>
  );
}