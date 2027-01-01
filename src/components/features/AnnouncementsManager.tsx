"use client";

import { useState } from "react";
import { AnnouncementForm, type AnnouncementFormValues } from "@/components/features/announcements/AnnouncementForm";
import { AnnouncementList } from "@/components/features/announcements/AnnouncementList";
import { AsyncView } from "@/components/features/AsyncView";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { LoadMoreButton } from "@/components/ui/LoadMoreButton";
import { useToast } from "@/components/ui/Toast";
import { usePagedList } from "@/hooks/usePagedList";
import { toUserMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { deleteAnnouncement, listClubAnnouncementsPage, postAnnouncement } from "@/services/announcements";
import type { Announcement } from "@/types/announcements";

const EMPTY: AnnouncementFormValues = { title: "", body: "", pinned: false };

/**
 * Container: paging, validation and mutations.
 * Presentation lives in announcements/AnnouncementForm + AnnouncementList.
 */
export function AnnouncementsManager({ clubId }: { clubId: string }) {
  const { t, locale } = useI18n();
  const { toast } = useToast();
  const { items: data, loading, loadingMore, error, hasMore, loadMore, reload } =
    usePagedList((req) => listClubAnnouncementsPage(clubId, req), [clubId], 30);

  const [values, setValues] = useState<AnnouncementFormValues>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<Announcement | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const ti = values.title.trim();
    const b = values.body.trim();
    if (ti.length < 3) return setFormError(t("it.err.titleShort"));
    if (ti.length > 120) return setFormError(t("it.err.titleLong"));
    if (!b) return setFormError(t("ann.err.textEmpty"));
    if (b.length > 2000) return setFormError(t("ann.err.textLong"));
    setBusy(true);
    setFormError(null);
    try {
      const r = await postAnnouncement({ clubId, title: ti, body: b, pinned: values.pinned });
      toast(pluralize(locale, r.notified, PLURALS.membersNotified), "success");
      setValues(EMPTY);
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
      await deleteAnnouncement(toDelete.id);
      toast(t("it.deleted"), "success");
      setToDelete(null);
      reload();
    } catch (err) {
      toast(toUserMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <AnnouncementForm values={values} error={formError} busy={busy} onChange={setValues} onSubmit={submit} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        <AnnouncementList items={data} onDelete={setToDelete} />
        <LoadMoreButton hasMore={hasMore} loading={loadingMore} onClick={loadMore} />
      </AsyncView>
      <ConfirmDialog
        open={!!toDelete} danger loading={busy}
        title={t("ann.deleteTitle")} message={t("ann.deleteMsg", { title: toDelete?.title ?? "" })}
        onCancel={() => setToDelete(null)} onConfirm={remove} confirmLabel={t("common.delete")}
      />
    </>
  );
}
