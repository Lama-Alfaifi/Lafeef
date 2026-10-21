"use client";

import { useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataTable } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { errorMessage } from "@/lib/api";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { createCategory, deleteCategory, listCategories, renameCategory } from "@/services/categories";
import { listClubs } from "@/services/clubs";
import type { Category } from "@/types";

export default function AdminCategoriesPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const { data, loading, error, reload } = useAsync(
    async () => ({ categories: await listCategories(), clubs: await listClubs() }),
    [],
  );

  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [toDelete, setToDelete] = useState<Category | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try {
      await fn();
      toast(ok, "success");
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  const used = (id: string) => data?.clubs.filter((c) => c.categoryId === id).length ?? 0;

  return (
    <>
      <PageHeader title={t("ac.title")} description={t("ac.desc")} />

      <form
        className="mb-6 flex max-w-md gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (name.trim().length < 2) return toast(t("ac.errName"), "error");
          if (data?.categories.some((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase())) {
            return toast(t("ac.errExists"), "error");
          }
          await run(() => createCategory(name.trim()), t("ac.added"));
          setName("");
        }}
      >
        <Input dir="auto" placeholder={t("ac.placeholder")} value={name} onChange={(e) => setName(e.target.value)} aria-label={t("ac.newAria")} />
        <Button type="submit" loading={busy}>{t("ac.add")}</Button>
      </form>

      <AsyncView loading={loading} error={error} onRetry={reload}>
        <DataTable
          rows={data?.categories ?? []}
          rowKey={(c) => c.id}
          emptyTitle={t("ac.empty.title")}
          emptyDescription={t("ac.empty.desc")}
          columns={[
            {
              header: t("ac.col.name"),
              cell: (c) =>
                editing?.id === c.id ? (
                  <Input dir="auto" value={editing.name} onChange={(e) => setEditing({ id: c.id, name: e.target.value })} autoFocus />
                ) : (
                  <span dir="auto" className="font-medium">{c.name}</span>
                ),
            },
            { header: t("ac.col.clubs"), cell: (c) => used(c.id) },
            {
              header: "",
              cell: (c) => (
                <div className="flex justify-end gap-1">
                  {editing?.id === c.id ? (
                    <>
                      <Button
                        size="sm"
                        loading={busy}
                        onClick={async () => {
                          await run(() => renameCategory(c.id, editing.name), t("ac.renamed"));
                          setEditing(null);
                        }}
                      >
                        {t("common.save")}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>{t("common.cancel")}</Button>
                    </>
                  ) : (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => setEditing({ id: c.id, name: c.name })}>{t("ac.rename")}</Button>
                      <Button size="sm" variant="ghost" disabled={used(c.id) > 0} title={used(c.id) > 0 ? t("ac.inUse") : undefined} onClick={() => setToDelete(c)}>
                        {t("common.delete")}
                      </Button>
                    </>
                  )}
                </div>
              ),
            },
          ]}
        />
      </AsyncView>

      <ConfirmDialog
        open={!!toDelete}
        danger
        loading={busy}
        title={t("ac.confirmTitle")}
        message={t("ac.confirmMsg", { name: toDelete?.name ?? "" })}
        confirmLabel={t("common.delete")}
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          await run(() => deleteCategory(toDelete!.id), t("ac.deleted"));
          setToDelete(null);
        }}
      />
    </>
  );
}