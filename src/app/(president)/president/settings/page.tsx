"use client";

import { AsyncView } from "@/components/features/AsyncView";
import { ClubForm } from "@/components/features/ClubForm";
import { ClubGate } from "@/components/features/ClubGate";
import { ClubLanguageCard } from "@/components/features/ClubLanguageCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionCard } from "@/components/ui/Section";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { listCategories } from "@/services/categories";
import { updateClub } from "@/services/clubs";

export default function Page() {
  const { t } = useI18n();
  const { toast } = useToast();
  const cats = useAsync(listCategories, []);
  return (
    <ClubGate>
      {(club, reloadClub) => (
        <>
          <PageHeader eyebrow={t("role.president")} title={t("nav.clubSettings")} description={t("cs.desc")} />
          <div className="max-w-2xl space-y-6">
            <ClubLanguageCard club={club} onSaved={reloadClub} />
          <AsyncView loading={cats.loading} error={cats.error} onRetry={cats.reload}>
            <SectionCard title={t("nav.clubSettings")} description={t("cs.desc")}>
              <ClubForm
                mode="president" initial={club} categories={cats.data ?? []}
                onSubmit={async (v) => {
                  // Only the fields the Firestore rules allow a president to change.
                  await updateClub(club.id, {
                    description: v.description, mission: v.mission, goals: v.goals, logoUrl: v.logoUrl, coverUrl: v.coverUrl,
                    contact: v.contact, socialLinks: v.socialLinks, location: v.location,
                  });
                  toast(t("cs.updated"), "success");
                  reloadClub();
                }}
              />
            </SectionCard>
          </AsyncView>
          </div>
        </>
      )}
    </ClubGate>
  );
}