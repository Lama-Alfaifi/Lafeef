"use client";

import { Button } from "@/components/ui/Button";
import { Field, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { UserProfile } from "@/types";

/** Presentational nomination dialog; the assign call stays in the clubs page. */
export function AssignPresidentModal({
  clubName, students, assignee, busy, onAssignee, onCancel, onConfirm,
}: {
  clubName: string | null;
  students: UserProfile[];
  assignee: string;
  busy: boolean;
  onAssignee: (uid: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useI18n();
  return (
    <Modal open={clubName !== null} onClose={onCancel} title={t("acl.presidentOf", { name: clubName ?? "" })}>
      <div className="space-y-4">
        <Field label={t("acl.student")} hint={t("acl.studentHint")}>
          <Select value={assignee} onChange={(e) => onAssignee(e.target.value)}>
            <option value="">{t("acl.chooseStudent")}</option>
            {students.map((u) => <option key={u.uid} value={u.uid}>{u.name} — {u.email}</option>)}
          </Select>
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onCancel}>{t("common.cancel")}</Button>
          <Button loading={busy} disabled={!assignee} onClick={onConfirm}>{t("acl.sendRequest")}</Button>
        </div>
      </div>
    </Modal>
  );
}
