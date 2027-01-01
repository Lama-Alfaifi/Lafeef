"use client";

import { CheckInScanner } from "@/components/features/CheckInScanner";
import { Modal } from "@/components/ui/Modal";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { ManagedItem } from "./ItemsTable";

/** Check-in scanner dialog; closing refreshes attendance in the container. */
export function ScannerPanel({ item, onClose }: { item: ManagedItem | null; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Modal open={item !== null} onClose={onClose} title={t("it.checkinTitle", { title: item?.title ?? "" })}>
      {item && <CheckInScanner eventId={item.id} />}
    </Modal>
  );
}
