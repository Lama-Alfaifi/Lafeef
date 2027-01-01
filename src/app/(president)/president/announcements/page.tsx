"use client";

import { AnnouncementsManager } from "@/components/features/AnnouncementsManager";
import { ClubGate } from "@/components/features/ClubGate";
import { PageHeader } from "@/components/layout/PageHeader";
import { useI18n } from "@/lib/i18n/I18nProvider";

export default function PresidentAnnouncementsPage() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader eyebrow={t("role.president")} title={t("nav.announcements")} description={t("ann.pageDesc")} />
      <ClubGate>{(club) => <AnnouncementsManager clubId={club.id} />}</ClubGate>
    </>
  );
}