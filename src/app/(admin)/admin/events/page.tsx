"use client";

import { useMemo, useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataTable } from "@/components/ui/DataTable";
import { Select } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { usePagination } from "@/hooks/usePagination";
import { errorMessage } from "@/lib/api";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { deleteEvent, listAllEvents } from "@/services/clubItems";
import { listClubs } from "@/services/clubs";
import type { ClubEvent } from "@/types";
import { formatDate } from "@/utils/format";

export default function AdminEventsPage() {
  const { t, locale } = useI18n();
  const { toast } = useToast();
  const { data, loading, error, reload } = useAsync(async () => {
    const [events, clubs] = await Promise.all([listAllEvents(), listClubs()]);
    return { events: events.reverse(), names: new Map(clubs.map((c) => [c.id, c.name])) };
  }, []);
  const [target, setTarget] = useState<ClubEvent | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [clubId, setClubId] = useState("");
  const [when, setWhen] = useState("");
  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    const now = Date.now();
    return (data?.events ?? []).filter(
      (e) => (!clubId || e.clubId === clubId) && (!when || (when === "upcoming" ? e.startsAt >= now : e.startsAt < now)) && (!term || `${e.title} ${e.description}`.toLowerCase().includes(term)),
    );
  }, [data, query, clubId, when]);
  const pager = usePagination(rows, 10);

  async function remove() {
    if (!target) return;
    setBusy(true);
    try {
      await deleteEvent(target.id);
      toast(t("ae.removed"), "success");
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
      <PageHeader title={t("ae.title")} description={t("ae.desc")} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px_160px]">
          <SearchInput value={query} onChange={setQuery} label={t("ae.search")} placeholder={t("ae.searchPh")} />
          <Select value={clubId} onChange={(e) => setClubId(e.target.value)} aria-label={t("ae.filterClub")}>
            <option value="">{t("ae.allClubs")}</option>
            {[...(data?.names ?? [])].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </Select>
          <Select value={when} onChange={(e) => setWhen(e.target.value)} aria-label={t("ae.filterTime")}>
            <option value="">{t("ae.anyTime")}</option>
            <option value="upcoming">{t("ae.upcoming")}</option>
            <option value="past">{t("ae.past")}</option>
          </Select>
        </div>
        <p className="mb-3 text-sm text-slate-500" aria-live="polite">{pluralize(locale, rows.length, PLURALS.events)}</p>
        <DataTable
          rows={pager.items} rowKey={(e) => e.id} emptyTitle={t("ae.empty")} emptyDescription={t("ae.emptyDesc")}
          columns={[
            { header: t("ae.col.event"), cell: (e) => <div><p dir="auto" className="font-medium">{e.title}</p>{e.description && <p dir="auto" className="line-clamp-1 text-xs text-slate-500">{e.description}</p>}</div> },
            { header: t("ae.col.club"), cell: (e) => <span dir="auto">{data!.names.get(e.clubId) ?? t("ad.unknown")}</span> },
            { header: t("ae.col.date"), cell: (e) => <span className="flex items-center gap-2">{formatDate(e.startsAt)}<Badge tone={e.startsAt >= Date.now() ? "green" : "gray"}>{e.startsAt >= Date.now() ? t("ae.upcoming") : t("ae.past")}</Badge></span> },
            { header: t("ae.col.actions"), cell: (e) => <Button size="sm" variant="ghost" onClick={() => setTarget(e)} aria-label={t("ae.removeAria", { title: e.title })}>{t("ae.remove")}</Button> },
          ]}
        />
        <Pagination page={pager.page} pageCount={pager.pageCount} onChange={pager.setPage} label={t("ae.pages")} />
      </AsyncView>
      <ConfirmDialog open={!!target} danger loading={busy} title={t("ae.confirmTitle")} message={t("ae.confirmMsg", { title: target?.title ?? "" })} confirmLabel={t("ae.remove")} onCancel={() => setTarget(null)} onConfirm={remove} />
    </>
  );
}