"use client";

import { useMemo, useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { CheckInScanner } from "@/components/features/CheckInScanner";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataTable } from "@/components/ui/DataTable";
import { Field, FormError, Input, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { usePagination } from "@/hooks/usePagination";
import { summarizeAttendance, type EventAttendanceCount } from "@/lib/analytics/attendance";
import { checkInState } from "@/lib/checkin/window";
import { toUserMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { getClubEventAttendance } from "@/services/attendance";
import {
  createActivity, createEvent, deleteActivity, deleteEvent, listClubActivities, listClubEvents, updateActivity, updateEvent,
} from "@/services/clubItems";
import type { ClubActivity, ClubEvent } from "@/types";
import { partitionByTime } from "@/utils/calendar";
import { formatDate } from "@/utils/format";
import { fromLocalInput, toLocalInput } from "@/utils/links";

type Item = { id: string; title: string; description: string; date: number; location?: string };

/** One manager for both events (upcoming, have a location) and activities (things the club already did). */
export function ItemsManager({ kind, clubId, uid }: { kind: "event" | "activity"; clubId: string; uid: string }) {
  const isEvent = kind === "event";
  const { t, locale } = useI18n();
  const { toast } = useToast();
  const { data, loading, error, reload } = useAsync<Item[]>(async () => {
    if (isEvent) return (await listClubEvents(clubId)).map((e) => ({ id: e.id, title: e.title, description: e.description, date: e.startsAt, location: e.location }));
    return (await listClubActivities(clubId)).map((a) => ({ id: a.id, title: a.title, description: a.description, date: a.occurredAt }));
  }, [clubId, kind]);

  // Attendance counts are an add-on: if they fail to load the table still works (shows "—").
  const attendance = useAsync<Record<string, EventAttendanceCount>>(
    async () => (isEvent ? (await getClubEventAttendance(clubId)).stats : {}),
    [clubId, kind],
  );
  const stats = useMemo(() => attendance.data ?? {}, [attendance.data]);

  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [form, setForm] = useState({ title: "", description: "", date: toLocalInput(Date.now()), location: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Item | null>(null);
  const [scanning, setScanning] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("upcoming");
  const [query, setQuery] = useState("");

  const items = useMemo(() => data ?? [], [data]);
  const searched = useMemo(() => {
    const term = query.trim().toLowerCase();
    return term ? items.filter((i) => `${i.title} ${i.description} ${i.location ?? ""}`.toLowerCase().includes(term)) : items;
  }, [items, query]);
  const { upcoming, past } = useMemo(() => partitionByTime(searched, (i) => i.date, Date.now()), [searched]);
  const rows = isEvent ? (tab === "past" ? past : upcoming) : [...searched].sort((a, b) => b.date - a.date);
  const pager = usePagination(rows, 10);
  const summary = useMemo(
    () => (isEvent ? summarizeAttendance(items.map((i) => ({ id: i.id, startsAt: i.date })), stats) : null),
    [isEvent, items, stats],
  );

  function open(item: Item | "new") {
    setEditing(item);
    setFormError(null);
    setForm(item === "new" ? { title: "", description: "", date: toLocalInput(Date.now()), location: "" }
      : { title: item.title, description: item.description, date: toLocalInput(item.date), location: item.location ?? "" });
  }

  function closeScanner() {
    setScanning(null);
    attendance.reload();
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (form.title.trim().length < 3) return setFormError(t("it.err.titleShort"));
    if (form.title.trim().length > 120) return setFormError(t("it.err.titleLong"));
    if (form.description.trim().length > 2000) return setFormError(t("it.err.descLong"));
    if (form.location.trim().length > 200) return setFormError(t("it.err.locLong"));
    const date = fromLocalInput(form.date);
    if (Number.isNaN(date)) return setFormError(t("it.err.date"));
    setBusy(true);
    try {
      const base = { title: form.title.trim(), description: form.description.trim() };
      if (isEvent) {
        const ev = { ...base, startsAt: date, location: form.location.trim() };
        if (editing === "new") await createEvent({ ...ev, clubId, createdBy: uid } as Omit<ClubEvent, "id">);
        else await updateEvent((editing as Item).id, ev);
      } else {
        const ac = { ...base, occurredAt: date };
        if (editing === "new") await createActivity({ ...ac, clubId, createdBy: uid } as Omit<ClubActivity, "id">);
        else await updateActivity((editing as Item).id, ac);
      }
      toast(t("it.saved"), "success");
      setEditing(null);
      reload();
    } catch (err) {
      setFormError(toUserMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!toDelete) return;
    setBusy(true);
    try {
      await (isEvent ? deleteEvent(toDelete.id) : deleteActivity(toDelete.id));
      toast(t("it.deleted"), "success");
      setToDelete(null);
      reload();
    } catch (err) {
      toast(toUserMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  const searching = query.trim() !== "";
  const emptyTitle = searching
    ? (isEvent ? t("it.noMatchEvents") : t("it.noMatchActivities"))
    : isEvent && tab === "past" ? t("ev.noPast")
    : isEvent ? t("it.noEventsYet") : t("it.noActivitiesYet");
  const emptyDescription = searching ? t("it.tryOther") : isEvent ? t("it.createFirstEvent") : t("it.createFirstActivity");

  return (
    <>
      <PageHeader
        title={isEvent ? t("ev.title") : t("nav.activities")}
        description={isEvent ? t("it.descEvents") : t("it.descActivities")}
        actions={<Button onClick={() => open("new")}>{isEvent ? t("it.addEvent") : t("it.addActivity")}</Button>}
      />
      <div className="mb-4 max-w-md">
        <SearchInput
          value={query} onChange={setQuery}
          label={isEvent ? t("ev.searchLabel") : t("it.searchActivities")}
          placeholder={isEvent ? t("ev.searchPh") : t("it.searchActivitiesPh")}
        />
      </div>
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {summary && summary.rate !== null && (
          <p className="mb-4 text-sm text-ink-700">
            {t("it.attendance", {
              rate: Math.round(summary.rate * 100),
              attended: summary.attended,
              rsvps: summary.rsvps,
              events: pluralize(locale, summary.eventsMeasured, PLURALS.finishedEvents),
            })}
          </p>
        )}
        {isEvent && (
          <div className="mb-4">
            <Tabs id="manage-events" label={t("it.eventTime")} value={tab} onChange={setTab} items={[
              { value: "upcoming", label: t("ev.upcoming"), count: upcoming.length },
              { value: "past", label: t("ev.past"), count: past.length },
            ]} />
          </div>
        )}
        <DataTable
          rows={pager.items} rowKey={(i) => i.id}
          emptyTitle={emptyTitle}
          emptyDescription={emptyDescription}
          columns={[
            { header: t("it.col.title"), cell: (i) => <div><p dir="auto" className="font-medium">{i.title}</p>{i.description && <p dir="auto" className="line-clamp-1 text-xs text-slate-500">{i.description}</p>}</div> },
            { header: t("it.col.date"), cell: (i) => <span className="flex items-center gap-2">{formatDate(i.date)}{isEvent && <Badge tone={i.date >= Date.now() ? "green" : "gray"}>{i.date >= Date.now() ? t("ev.upcoming") : t("ev.past")}</Badge>}</span> },
            ...(isEvent ? [
              { header: t("it.col.location"), cell: (i: Item) => <span dir="auto">{i.location || "—"}</span> },
              { header: t("it.col.attended"), cell: (i: Item) => (stats[i.id] ? `${stats[i.id]!.attended} / ${stats[i.id]!.rsvps}` : "0 / 0") },
            ] : []),
            { header: t("it.col.actions"), cell: (i) => (
              <div className="flex flex-wrap gap-1">
                {isEvent && checkInState(i.date) === "open" && (
                  <Button size="sm" onClick={() => setScanning(i)} aria-label={t("it.checkinAria", { title: i.title })}>{t("it.checkin")}</Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => open(i)} aria-label={t("it.editAria", { title: i.title })}>{t("common.edit")}</Button>
                <Button size="sm" variant="ghost" onClick={() => setToDelete(i)} aria-label={t("it.deleteAria", { title: i.title })}>{t("common.delete")}</Button>
              </div>
            ) },
          ]}
        />
        <Pagination page={pager.page} pageCount={pager.pageCount} onChange={pager.setPage} label={isEvent ? t("ev.pages") : t("it.pagesActivities")} />
      </AsyncView>
      <Modal
        open={editing !== null} onClose={() => setEditing(null)}
        title={editing === "new" ? (isEvent ? t("it.newEvent") : t("it.newActivity")) : (isEvent ? t("it.editEvent") : t("it.editActivity"))}
      >
        <form onSubmit={save} className="space-y-4">
          <FormError message={formError} />
          <Field label={t("it.f.title")}><Input dir="auto" value={form.title} maxLength={120} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></Field>
          <Field label={t("it.f.description")}><Textarea dir="auto" value={form.description} maxLength={2000} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label={isEvent ? t("it.f.startsAt") : t("it.f.happenedOn")}><Input type="datetime-local" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></Field>
          {isEvent && <Field label={t("it.f.location")}><Input dir="auto" value={form.location} maxLength={200} onChange={(e) => setForm({ ...form, location: e.target.value })} /></Field>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditing(null)}>{t("common.cancel")}</Button>
            <Button type="submit" loading={busy}>{t("common.save")}</Button>
          </div>
        </form>
      </Modal>
      <Modal open={scanning !== null} onClose={closeScanner} title={t("it.checkinTitle", { title: scanning?.title ?? "" })}>
        {scanning && <CheckInScanner eventId={scanning.id} />}
      </Modal>
      <ConfirmDialog
        open={!!toDelete} danger loading={busy}
        title={isEvent ? t("it.deleteEventTitle") : t("it.deleteActivityTitle")}
        message={t("it.deleteMsg", { title: toDelete?.title ?? "" })}
        onCancel={() => setToDelete(null)} onConfirm={remove} confirmLabel={t("common.delete")}
      />
    </>
  );
}