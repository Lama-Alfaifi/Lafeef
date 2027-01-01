"use client";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { errorMessage } from "@/lib/api";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { listMyPendingAssignments, respondToAssignment } from "@/services/assignments";
import { listClubs } from "@/services/clubs";
import { useState } from "react";

/** Pending president nominations: accept/decline happens here (server route changes the role). */
export function AssignmentsPanel({ uid }: { uid: string }) {
  const { toast } = useToast();
  const { t } = useI18n();
  const { data, reload } = useAsync(async () => {
    const [list, clubs] = await Promise.all([listMyPendingAssignments(uid), listClubs()]);
    const byId = new Map(clubs.map((c) => [c.id, c]));
    return list.map((a) => ({ a, club: byId.get(a.clubId) ?? null }));
  }, [uid]);
  const [busy, setBusy] = useState<string | null>(null);
  if (!data?.length) return null;

  async function respond(id: string, accept: boolean) {
    setBusy(id);
    try {
      await respondToAssignment(id, accept);
      toast(accept ? t("notif.assign.accepted") : t("notif.assign.declined"), "success");
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mb-6 space-y-3">
      {data.map(({ a, club }) => (
        <Card key={a.id} className="border-brass-200 bg-brass-50">
          <p dir="auto" className="font-bold text-ink-900">
            {club ? t("notif.assign.nominated", { club: club.name }) : t("notif.assign.nominatedNoName")}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-muted">{t("notif.assign.hint")}</p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" loading={busy === a.id} onClick={() => respond(a.id, true)}>{t("notif.assign.accept")}</Button>
            <Button size="sm" variant="secondary" disabled={busy === a.id} onClick={() => respond(a.id, false)}>{t("notif.assign.decline")}</Button>
          </div>
        </Card>
      ))}
    </div>
  );
}

