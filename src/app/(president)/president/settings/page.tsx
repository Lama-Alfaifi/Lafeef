"use client";

import { AsyncView } from "@/components/features/AsyncView";
import { ClubForm } from "@/components/features/ClubForm";
import { ClubGate } from "@/components/features/ClubGate";
import { ClubLanguageCard } from "@/components/features/ClubLanguageCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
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
          <PageHeader title={t("nav.clubSettings")} description={t("cs.desc")} />
          <div className="max-w-2xl">
            <ClubLanguageCard club={club} onSaved={reloadClub} />
          </div>
          <AsyncView loading={cats.loading} error={cats.error} onRetry={cats.reload}>
            <Card className="max-w-2xl">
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
            </Card>
          </AsyncView>
        </>
      )}
    </ClubGate>
  );
}