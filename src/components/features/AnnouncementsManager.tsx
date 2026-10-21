"use client";

import { useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Field, FormError, Input, Textarea } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { toUserMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { deleteAnnouncement, listClubAnnouncements, postAnnouncement } from "@/services/announcements";
import type { Announcement } from "@/types/announcements";
import { formatDateTime } from "@/utils/format";

export function AnnouncementsManager({ clubId }: { clubId: string }) {
  const { t, locale } = useI18n();
  const { toast } = useToast();
  const { data, loading, error, reload } = useAsync(async () => (await listClubAnnouncements(clubId)).announcements, [clubId]);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<Announcement | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const ti = title.trim();
    const b = body.trim();
    if (ti.length < 3) return setFormError(t("it.err.titleShort"));
    if (ti.length > 120) return setFormError(t("it.err.titleLong"));
    if (!b) return setFormError(t("ann.err.textEmpty"));
    if (b.length > 2000) return setFormError(t("ann.err.textLong"));
    setBusy(true);
    setFormError(null);
    try {
      const r = await postAnnouncement({ clubId, title: ti, body: b, pinned });
      toast(pluralize(locale, r.notified, PLURALS.membersNotified), "success");
      setTitle("");
      setBody("");
      setPinned(false);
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

  const list = data ?? [];
  return (
    <>
      <Card className="mb-6">
        <form onSubmit={submit} className="space-y-4">
          <FormError message={formError} />
          <Field label={t("it.f.title")}><Input dir="auto" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} required /></Field>
          <Field label={t("ann.f.body")}><Textarea dir="auto" value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} required /></Field>
          <label className="flex items-center gap-2 text-sm font-medium text-ink-700">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
            {t("ann.pin")}
          </label>
          <div className="flex justify-end">
            <Button type="submit" loading={busy}>{t("ann.post")}</Button>
          </div>
        </form>
      </Card>

      <AsyncView loading={loading} error={error} onRetry={reload}>
        {list.length === 0 ? (
          <EmptyState title={t("news.empty.title")} description={t("ann.empty.desc")} />
        ) : (
          <ul className="space-y-3">
            {list.map((a) => (
              <li key={a.id}>
                <Card>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p dir="auto" className="font-semibold">{a.title}</p>
                        {a.pinned && <Badge tone="green">{t("news.pinned")}</Badge>}
                      </div>
                      <p className="text-xs text-slate-500">{formatDateTime(a.createdAt)}</p>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => setToDelete(a)} aria-label={t("it.deleteAria", { title: a.title })}>{t("common.delete")}</Button>
                  </div>
                  <p dir="auto" className="mt-2 whitespace-pre-line text-sm text-ink-700">{a.body}</p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </AsyncView>

      <ConfirmDialog
        open={!!toDelete} danger loading={busy}
        title={t("ann.deleteTitle")} message={t("ann.deleteMsg", { title: toDelete?.title ?? "" })}
        onCancel={() => setToDelete(null)} onConfirm={remove} confirmLabel={t("common.delete")}
      />
    </>
  );
}