"use client";

import { AsyncView } from "@/components/features/AsyncView";
import { EmptyState } from "@/components/ui/States";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { getClubByPresident } from "@/services/clubs";
import type { Club } from "@/types";

/** Loads the president's own club once and hands it to the page. Presidents only ever see this club. */
export function ClubGate({ children }: { children: (club: Club, reloadClub: () => void) => React.ReactNode }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(() => getClubByPresident(user!.uid), [user?.uid]);
  return (
    <AsyncView loading={loading} error={error} onRetry={reload}>
      {data ? children(data, reload) : <EmptyState variant="no-permission" title={t("gate.noClub.title")} description={t("gate.noClub.desc")} />}
    </AsyncView>
  );
}