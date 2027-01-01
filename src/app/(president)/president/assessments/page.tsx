"use client";

import { useState } from "react";
import { AsyncView } from "@/components/features/AsyncView";
import { ClubGate } from "@/components/features/ClubGate";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { errorMessage } from "@/lib/api";
import type { MessageKey } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { PLURALS, pluralize } from "@/lib/i18n/plurals";
import { closeAndAnalyze, generateAssessment, listClubAssessments } from "@/services/assessments";
import { listClubAnalytics } from "@/services/insights";
import type { Assessment, Club } from "@/types";
import { getIsoWeekId } from "@/utils/dates";

const ANALYSIS_KEYS: Record<string, MessageKey> = {
  done: "pa.analysis.done",
  already_analyzed: "pa.analysis.already",
  no_assessment: "pa.analysis.none",
  in_progress: "pa.analysis.inProgress",
  cooldown: "pa.analysis.cooldown",
};
const QTYPE_KEYS: Record<string, MessageKey> = {
  rating: "pa.qt.rating",
  multiple_choice: "pa.qt.multiple_choice",
  short_answer: "pa.qt.short_answer",
};

function Assessments({ club }: { club: Club }) {
  const { t, locale } = useI18n();
  const { toast } = useToast();
  const { data, loading, error, reload } = useAsync(async () => {
    const [assessments, analytics] = await Promise.all([listClubAssessments(club.id), listClubAnalytics(club.id)]);
    return { assessments, analytics };
  }, [club.id]);
  const [busy, setBusy] = useState<string | null>(null);
  const [closing, setClosing] = useState<Assessment | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const thisWeek = getIsoWeekId();

  const analysisText = (status: string) => t(ANALYSIS_KEYS[status] ?? "pa.done");

  async function generate() {
    setBusy("gen");
    try {
      const r = await generateAssessment(club.id);
      if (r.status === "created") toast(t("pa.created"), "success");
      else if (r.status === "exists") toast(t("pa.exists"), "info");
      else toast(t("pa.notCreated", { reason: r.reason ?? "—" }), "info");
      reload();
    } catch (e) {
      toast(errorMessage(e), "error"); // AI/network failure: the rest of the platform keeps working
    } finally {
      setBusy(null);
    }
  }

  async function closeIt() {
    if (!closing) return;
    setBusy("close");
    try {
      const r = await closeAndAnalyze(club.id, closing.weekId);
      if (r.status === "below_threshold") toast(t("pa.below", { resp: pluralize(locale, r.responseCount ?? 0, PLURALS.responses), required: r.required ?? 0 }), "info");
      else if (r.status === "ai_failed") toast(r.message ?? t("pa.aiFailed"), "error");
      else toast(analysisText(r.status), "success");
      setClosing(null);
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  }

  async function runAnalysis(a: Assessment) {
    setBusy(a.id);
    try {
      const r = await closeAndAnalyze(club.id, a.weekId);
      if (r.status === "ai_failed") toast(r.message ?? t("pa.aiFailedShort"), "error");
      else toast(analysisText(r.status), "success");
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  }

  const stats = new Map((data?.analytics ?? []).map((a) => [a.weekId, a]));
  const hasThisWeek = data?.assessments.some((a) => a.weekId === thisWeek);

  return (
    <>
      <PageHeader
        eyebrow={t("role.president")}
        title={t("nav.weeklyAssessments")}
        description={t("pa.desc")}
        actions={!hasThisWeek ? <Button loading={busy === "gen"} onClick={generate}>{t("pa.generate")}</Button> : undefined}
      />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {(data?.assessments.length ?? 0) === 0 ? (
          <EmptyState title={t("pa.empty.title")} description={t("pa.empty.desc")} />
        ) : (
          <div className="space-y-3">
            {data!.assessments.map((a) => {
              const s = stats.get(a.weekId);
              return (
                <Card key={a.id}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="flex flex-wrap items-center gap-2 font-bold text-ink-900"><span dir="ltr" className="tabular-nums">{a.weekId}</span> <Badge tone={a.status === "open" ? "green" : "gray"}>{a.status === "open" ? t("pa.open") : t("pa.closed")}</Badge></p>
                      <p className="mt-1 text-sm tabular-nums text-muted">
                        {pluralize(locale, a.questions.length, PLURALS.questions)}
                        {s ? ` · ${pluralize(locale, s.responseCount, PLURALS.responses)} (${Math.round(s.responseRate * 100)}%)` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="ghost" aria-expanded={openId === a.id} aria-controls={`assessment-questions-${a.id}`} onClick={() => setOpenId(openId === a.id ? null : a.id)}>{openId === a.id ? t("pa.hide") : t("pa.view")}</Button>
                      {a.status === "open" && <Button size="sm" variant="secondary" onClick={() => setClosing(a)}>{t("pa.close")}</Button>}
                      {a.status === "closed" && !s && <Button size="sm" variant="secondary" loading={busy === a.id} onClick={() => runAnalysis(a)}>{t("pa.run")}</Button>}
                    </div>
                  </div>
                  {openId === a.id && (
                    <ol id={`assessment-questions-${a.id}`} className="mt-4 list-decimal space-y-2 rounded-control border border-line bg-faint p-4 ps-9 text-sm leading-relaxed text-ink-800">
                      {a.questions.map((q) => (
                        <li key={q.id} dir="auto">
                          <span className="break-words">{q.text}</span>{" "}
                          <Badge>{QTYPE_KEYS[q.type] ? t(QTYPE_KEYS[q.type]!) : q.type.replace("_", " ")}</Badge>
                        </li>
                      ))}
                    </ol>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </AsyncView>
      <ConfirmDialog
        open={!!closing} loading={busy === "close"} title={t("pa.confirmTitle")} confirmLabel={t("pa.close")}
        message={t("pa.confirmMsg")}
        onCancel={() => setClosing(null)} onConfirm={closeIt}
      />
    </>
  );
}

export default function Page() {
  return <ClubGate>{(club) => <Assessments club={club} />}</ClubGate>;
}