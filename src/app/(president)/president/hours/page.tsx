"use client";

import { useMemo, useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { ClubGate } from "@/components/features/ClubGate";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { usePagination } from "@/hooks/usePagination";
import { errorMessage } from "@/lib/api";
import { parseHours } from "@/lib/achievements/hours";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { getClubEventAttendance } from "@/services/attendance";
import { listClubEvents } from "@/services/clubItems";
import { setEventHours } from "@/services/hours";
import type { ClubEvent } from "@/types";
import { formatDate } from "@/utils/format";

function Hours({ clubId }: { clubId: string }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const { data, loading, error, reload } = useAsync(async () => {
    const [events, att] = await Promise.all([listClubEvents(clubId), getClubEventAttendance(clubId)]);
    return { events, stats: att.stats };
  }, [clubId]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const events = useMemo(() => data?.events ?? [], [data]);
  const pager = usePagination(events, 10);

  const shown = (e: ClubEvent) => draft[e.id] ?? (e.hours === undefined ? "" : String(e.hours));
  const dirty = (e: ClubEvent) => draft[e.id] !== undefined && draft[e.id] !== (e.hours === undefined ? "" : String(e.hours));

  async function save(e: ClubEvent) {
    const parsed = parseHours(shown(e));
    if (!parsed.ok) return toast(t("hrs.err"), "error");
    setBusy(e.id);
    try {
      await setEventHours(e.id, parsed.value);
      toast(parsed.value === null ? t("hrs.cleared") : t("hrs.saved"), "success");
      setDraft((d) => {
        const copy = { ...d };
        delete copy[e.id];
        return copy;
      });
      reload();
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <AsyncView loading={loading} error={error} onRetry={reload}>
      <DataTable
        rows={pager.items}
        rowKey={(e) => e.id}
        emptyTitle={t("hrs.empty.title")}
        emptyDescription={t("hrs.empty.desc")}
        caption={t("hrs.title")}
        columns={[
          { header: t("hrs.col.event"), cell: (e) => <span dir="auto" className="break-words font-medium">{e.title}</span> },
          { header: t("hrs.col.date"), cell: (e) => formatDate(e.startsAt) },
          { header: t("hrs.col.attended"), cell: (e) => <span className="tabular-nums">{data?.stats[e.id]?.attended ?? 0}</span> },
          {
            header: t("hrs.col.hours"),
            cell: (e) => (
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  dir="ltr"
                  inputMode="decimal"
                  className="min-h-11 w-24 tabular-nums"
                  value={shown(e)}
                  placeholder={t("hrs.placeholder")}
                  aria-label={t("hrs.inputAria", { title: e.title })}
                  onChange={(ev) => setDraft((d) => ({ ...d, [e.id]: ev.target.value }))}
                />
                <Button size="sm" disabled={!dirty(e)} loading={busy === e.id} onClick={() => save(e)}>{t("common.save")}</Button>
                {e.hours === undefined && !dirty(e) && <Badge tone="yellow">{t("hrs.notSet")}</Badge>}
              </div>
            ),
          },
        ]}
      />
      <Pagination page={pager.page} pageCount={pager.pageCount} onChange={pager.setPage} label={t("hrs.pages")} />
    </AsyncView>
  );
}

export default function Page() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader eyebrow={t("role.president")} title={t("hrs.title")} description={t("hrs.desc")} />
      <ClubGate>{(club) => <Hours clubId={club.id} />}</ClubGate>
    </>
  );
}