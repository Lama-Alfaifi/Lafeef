"use client";

import Link from "next/link";
import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { listOpenAssessmentsFor } from "@/services/assessments";
import { listClubs } from "@/services/clubs";
import { listMyMemberships } from "@/services/memberships";
import { estimateMinutes } from "@/utils/assessmentFlow";

export default function AssessmentPage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const uid = user!.uid;
  const { data, loading, error, reload } = useAsync(async () => {
    const [memberships, clubs] = await Promise.all([listMyMemberships(uid), listClubs()]);
    const ids = memberships.filter((m) => m.status === "approved").map((m) => m.clubId);
    const items = await listOpenAssessmentsFor(uid, ids);
    // Pending first, then completed.
    items.sort((a, b) => Number(a.submitted) - Number(b.submitted));
    return { items, names: new Map(clubs.map((c) => [c.id, c.name])), hasClubs: ids.length > 0 };
  }, [uid]);

  const pending = data?.items.filter((i) => !i.submitted).length ?? 0;

  return (
    <>
      <PageHeader title={t("asm.title")} description={t("asm.desc")} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {!data?.hasClubs ? (
          <EmptyState title={t("asm.joinFirst.title")} description={t("asm.joinFirst.desc")} action={<Link href="/clubs" className="text-sm font-medium text-brand-600 hover:underline">{t("asm.explore")}</Link>} />
        ) : data.items.length === 0 ? (
          <EmptyState title={t("asm.none.title")} description={t("asm.none.desc")} />
        ) : (
          <div className="space-y-4">
            {pending > 0 ? <Alert tone="info">{pluralize(locale, pending, PLURALS.assessmentsWaiting)}</Alert> : <Alert tone="success">{t("asm.caughtUp")}</Alert>}
            <ul className="grid gap-4 md:grid-cols-2">
              {data.items.map(({ assessment, submitted }) => (
                <li key={assessment.id}>
                  <Card className="flex h-full flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 dir="auto" className="font-semibold">{data.names.get(assessment.clubId) ?? t("club.fallback")}</h2>
                        <p className="text-sm text-slate-500">
                          {assessment.weekId} · {pluralize(locale, assessment.questions.length, PLURALS.questions)} · {t("asm.minutes", { n: estimateMinutes(assessment.questions) })}
                        </p>
                      </div>
                      <Badge tone={submitted ? "green" : "yellow"}>{submitted ? t("asm.submitted") : t("asm.todo")}</Badge>
                    </div>
                    <div className="mt-4 flex flex-1 items-end">
                      {submitted ? (
                        <p className="text-sm text-slate-500">{t("asm.thanksRecorded")}</p>
                      ) : (
                        <Link href={`/assessment/${assessment.id}`} className="inline-flex items-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">{t("asm.start")}</Link>
                      )}
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        )}
      </AsyncView>
    </>
  );
}