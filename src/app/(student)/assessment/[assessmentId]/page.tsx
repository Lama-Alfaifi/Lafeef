"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { AssessmentForm } from "@/components/features/AssessmentForm";
import { AsyncView } from "@/components/features/AsyncView";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Card } from "@/components/ui/Card";
import { buttonClass } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { getAssessment, getMyResponse, submitResponse } from "@/services/assessments";
import { getClub } from "@/services/clubs";
import { estimateMinutes } from "@/utils/assessmentFlow";

export default function AssessmentDetailPage() {
  const { t, locale } = useI18n();
  const { assessmentId } = useParams<{ assessmentId: string }>();
  const { user } = useAuth();
  const uid = user!.uid;
  const { data, loading, error, reload } = useAsync(async () => {
    const assessment = await getAssessment(assessmentId);
    if (!assessment) return null;
    const [club, response] = await Promise.all([getClub(assessment.clubId), getMyResponse(assessment.id, uid)]);
    return { assessment, clubName: club?.name ?? null, submitted: !!response };
  }, [assessmentId, uid]);

  const back = <Link href="/assessment" className={buttonClass("secondary", "sm")}>{t("common.back")}</Link>;

  return (
    <AsyncView loading={loading} error={error} onRetry={reload}>
      {!data ? (
        <EmptyState title={t("asm.notFound.title")} description={t("asm.notFound.desc")} action={<Link href="/assessment" className={buttonClass("secondary", "sm")}>{t("asm.backToList")}</Link>} />
      ) : (
        (() => {
          const clubName = data.clubName ?? t("club.your");
          return (
            <>
              <PageHeader
                title={`${clubName} · ${data.assessment.weekId}`}
                description={t("asm.detail.desc", { q: pluralize(locale, data.assessment.questions.length, PLURALS.questions), min: estimateMinutes(data.assessment.questions) })}
              />
              <Card className="mx-auto max-w-2xl rounded-card p-6 sm:p-8">
                {data.submitted ? (
                  <Alert tone="success" title={t("asm.already.title")} action={back}>{t("asm.already.body")}</Alert>
                ) : data.assessment.status !== "open" ? (
                  <Alert tone="warning" title={t("asm.closed.title")} action={back}>{t("asm.closed.body")}</Alert>
                ) : (
                  <AssessmentForm
                    assessment={data.assessment}
                    clubName={clubName}
                    onSubmit={(answers) => submitResponse(data.assessment, uid, answers)}
                  />
                )}
              </Card>
            </>
          );
        })()
      )}
    </AsyncView>
  );
}