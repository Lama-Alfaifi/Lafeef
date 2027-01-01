"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { Button } from "./Button";
import { Modal } from "./Modal";

export function ConfirmDialog({
  open, title, message, confirmLabel, danger, loading, onConfirm, onCancel,
}: {
  open: boolean; title: string; message: string; confirmLabel?: string;
  danger?: boolean; loading?: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  const { t } = useI18n();
  return (
    <Modal open={open} onClose={onCancel} title={title}>
      <p dir="auto" className="text-sm leading-relaxed text-muted">{message}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <Button variant="secondary" onClick={onCancel} disabled={loading}>{t("common.cancel")}</Button>
        <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} loading={loading}>{confirmLabel ?? t("ui.confirm")}</Button>
      </div>
    </Modal>
  );
}