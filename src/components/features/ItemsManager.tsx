"use client";

import { useMemo, useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { ItemForm, type ItemFormValues } from "@/components/features/items/ItemForm";
import { ItemsTable, type ManagedItem } from "@/components/features/items/ItemsTable";
import { ScannerPanel } from "@/components/features/items/ScannerPanel";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FilterBar } from "@/components/ui/FilterBar";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { TabPanel, Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { usePagination } from "@/hooks/usePagination";
import { summarizeAttendance, type EventAttendanceCount } from "@/lib/analytics/attendance";
import { toUserMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { getClubEventAttendance } from "@/services/attendance";
import {
  createActivity, createEvent, deleteActivity, deleteEvent, listClubActivities, listClubEvents, updateActivity, updateEvent,
} from "@/services/clubItems";
import type { ClubActivity, ClubEvent } from "@/types";
import { partitionByTime } from "@/utils/calendar";
import { fromLocalInput, toLocalInput } from "@/utils/links";

type Item = ManagedItem;

/**
 * Container for event/activity management: data, validation and mutations.
 * Presentation lives in items/ItemForm, items/ItemsTable, items/ScannerPanel.
 */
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
  const [form, setForm] = useState<ItemFormValues>({ title: "", description: "", date: toLocalInput(Date.now()), location: "" });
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
  const title = isEvent ? t("ev.title") : t("nav.activities");

  const table = (
    <>
      <ItemsTable
        isEvent={isEvent} rows={pager.items} stats={stats} caption={title}
        emptyTitle={emptyTitle} emptyDescription={emptyDescription} searching={searching}
        onEdit={open} onDelete={setToDelete} onScan={setScanning}
      />
      <Pagination page={pager.page} pageCount={pager.pageCount} onChange={pager.setPage} label={isEvent ? t("ev.pages") : t("it.pagesActivities")} />
    </>
  );

  return (
    <>
      <PageHeader
        eyebrow={t("role.president")}
        title={title}
        description={isEvent ? t("it.descEvents") : t("it.descActivities")}
        actions={<Button onClick={() => open("new")}>{isEvent ? t("it.addEvent") : t("it.addActivity")}</Button>}
      />
      <FilterBar label={t("ui.filters")}>
        <SearchInput
          value={query} onChange={setQuery}
          label={isEvent ? t("ev.searchLabel") : t("it.searchActivities")}
          placeholder={isEvent ? t("ev.searchPh") : t("it.searchActivitiesPh")}
        />
      </FilterBar>
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {summary && summary.rate !== null && (
          <Alert tone="info" className="mb-4" title={t("it.attendance", {
            rate: Math.round(summary.rate * 100),
            attended: summary.attended,
            rsvps: summary.rsvps,
            events: pluralize(locale, summary.eventsMeasured, PLURALS.finishedEvents),
          })} />
        )}
        {isEvent ? (
          <>
            <Tabs id="manage-events" label={t("it.eventTime")} value={tab} onChange={setTab} items={[
              { value: "upcoming", label: t("ev.upcoming"), count: upcoming.length },
              { value: "past", label: t("ev.past"), count: past.length },
            ]} />
            <TabPanel id="manage-events" value={tab} active={tab}>{table}</TabPanel>
          </>
        ) : table}
      </AsyncView>
      <Modal
        open={editing !== null} onClose={() => setEditing(null)}
        title={editing === "new" ? (isEvent ? t("it.newEvent") : t("it.newActivity")) : (isEvent ? t("it.editEvent") : t("it.editActivity"))}
      >
        <ItemForm
          isEvent={isEvent} form={form} error={formError} busy={busy}
          onChange={setForm} onSubmit={save} onCancel={() => setEditing(null)}
        />
      </Modal>
      <ScannerPanel item={scanning} onClose={closeScanner} />
      <ConfirmDialog
        open={!!toDelete} danger loading={busy}
        title={isEvent ? t("it.deleteEventTitle") : t("it.deleteActivityTitle")}
        message={t("it.deleteMsg", { title: toDelete?.title ?? "" })}
        onCancel={() => setToDelete(null)} onConfirm={remove} confirmLabel={t("common.delete")}
      />
    </>
  );
}
