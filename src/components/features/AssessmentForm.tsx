"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Field";
import { CheckIcon } from "@/components/ui/Icon";
import { ProgressBar } from "@/components/ui/Progress";
import { toUserMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { Assessment, AssessmentQuestion } from "@/types";
import { cleanAnswers, MAX_ANSWER_LENGTH, missingRequired, type Answers } from "@/utils/assessmentFlow";
import { RATING_MAX, RATING_MIN } from "@/utils/constants";
import { cn } from "@/utils/format";

const RATING_VALUES = Array.from({ length: RATING_MAX - RATING_MIN + 1 }, (_, k) => k + RATING_MIN);

type Shown = { empty: boolean; text: string };

function answerOf(q: AssessmentQuestion, answers: Answers, t: ReturnType<typeof useI18n>["t"]): Shown {
  const v = answers[q.id];
  if (v === undefined || (typeof v === "string" && v.trim() === "")) return { empty: !!q.required, text: q.required ? t("af.notAnswered") : t("af.skipped") };
  return { empty: false, text: q.type === "rating" ? `${v} / ${RATING_MAX}` : String(v) };
}

/**
 * One question per step, then a review step, then a confirmation. Required questions block "Next";
 * the final submit sends only valid answers. Individual answers are never shown to the club.
 */
export function AssessmentForm({ assessment, clubName, onSubmit }: { assessment: Assessment; clubName: string; onSubmit: (answers: Answers) => Promise<void> }) {
  const { t } = useI18n();
  const questions = assessment.questions;
  const total = questions.length;
  const [step, setStep] = useState(0); // 0..total-1 = questions, total = review
  const [answers, setAnswers] = useState<Answers>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const reviewing = step === total;
  const q = reviewing ? null : questions[step]!;

  useEffect(() => headingRef.current?.focus(), [step, done]);

  const set = (id: string, v: string | number) => {
    setError(null);
    setAnswers((a) => ({ ...a, [id]: v }));
  };

  function next() {
    if (q && q.required && missingRequired([q], answers).length) return setError(t("af.needAnswer"));
    setError(null);
    setStep((s) => s + 1);
  }

  async function submit() {
    const missing = missingRequired(questions, answers);
    if (missing.length) {
      setStep(questions.indexOf(missing[0]!));
      return setError(t("af.needRequired"));
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(cleanAnswers(questions, answers));
      setDone(true);
    } catch (err) {
      setError(toUserMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <div className="py-6 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-mint-100 text-mint-700 [&>svg]:h-7 [&>svg]:w-7"><CheckIcon /></div>
        <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold focus:outline-none">{t("af.thanks")}</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm text-ink-700">{t("af.thanksBody", { club: clubName })}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/assessment" className="inline-flex items-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">{t("asm.backToList")}</Link>
          <Link href="/home" className="inline-flex items-center rounded-lg px-4 py-2 text-sm font-medium text-ink-700 ring-1 ring-brand-200 hover:bg-brand-50">{t("af.goHome")}</Link>
        </div>
      </div>
    );

  return (
    <div>
      <ProgressBar value={reviewing ? total : step} max={total} label={reviewing ? t("af.review") : t("af.qOf", { n: step + 1, total })} showValue className="mb-6" />

      {q ? (
        <fieldset className="space-y-4">
          <legend className="w-full">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-500">{t(q.required ? "af.qOf" : "af.qOfOptional", { n: step + 1, total })}</span>
            <h2 ref={headingRef} tabIndex={-1} dir="auto" className="mt-1 text-lg font-semibold text-ink-900 focus:outline-none">{q.text}</h2>
          </legend>

          {q.type === "rating" && (
            <div>
              <div role="radiogroup" aria-label={q.text} className="flex flex-wrap items-center gap-2">
                {RATING_VALUES.map((n) => (
                  <button
                    key={n} type="button" role="radio" aria-checked={answers[q.id] === n} onClick={() => set(q.id, n)}
                    className={cn("h-12 w-12 rounded-xl border text-base font-medium transition", answers[q.id] === n ? "border-brand-600 bg-brand-600 text-white" : "border-brand-100 bg-white hover:border-brand-400 hover:bg-brand-50")}
                  >{n}</button>
                ))}
              </div>
              <div className="mt-2 flex max-w-xs justify-between text-xs text-slate-500"><span>{RATING_MIN} · {t("af.poor")}</span><span>{RATING_MAX} · {t("af.excellent")}</span></div>
            </div>
          )}

          {q.type === "multiple_choice" && (
            <div role="radiogroup" aria-label={q.text} className="space-y-2">
              {q.options?.map((o) => (
                <label key={o} dir="auto" className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition", answers[q.id] === o ? "border-brand-600 bg-brand-50" : "border-brand-100 bg-white hover:bg-brand-50")}>
                  <input type="radio" name={q.id} checked={answers[q.id] === o} onChange={() => set(q.id, o)} className="h-4 w-4 accent-brand-600" /> {o}
                </label>
              ))}
            </div>
          )}

          {q.type === "short_answer" && (
            <div>
              <Textarea rows={5} dir="auto" maxLength={MAX_ANSWER_LENGTH} aria-label={q.text} value={String(answers[q.id] ?? "")} onChange={(e) => set(q.id, e.target.value)} placeholder={t("af.placeholder")} />
              <p className="mt-1 text-end text-xs text-slate-400">{String(answers[q.id] ?? "").length} / {MAX_ANSWER_LENGTH}</p>
            </div>
          )}
        </fieldset>
      ) : (
        <div>
          <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-ink-900 focus:outline-none">{t("af.review")}</h2>
          <p className="mt-1 text-sm text-slate-500">{t("af.reviewHint")}</p>
          <ol className="mt-4 divide-y divide-brand-50 rounded-xl border border-brand-100">
            {questions.map((item, i) => {
              const shown = answerOf(item, answers, t);
              return (
                <li key={item.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p dir="auto" className="text-sm text-slate-500">{i + 1}. {item.text}</p>
                    <p dir="auto" className={cn("mt-0.5 break-words text-sm font-medium", shown.empty ? "text-coral-700" : "text-ink-900")}>{shown.text}</p>
                  </div>
                  <button type="button" onClick={() => { setError(null); setStep(i); }} className="shrink-0 text-sm font-medium text-brand-600 hover:underline" aria-label={t("af.editAria", { n: i + 1 })}>{t("common.edit")}</button>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {error && <Alert tone="danger" className="mt-4">{error}</Alert>}

      <div className="mt-6 flex items-center justify-between gap-3">
        <Button variant="secondary" onClick={() => { setError(null); setStep((s) => Math.max(0, s - 1)); }} disabled={step === 0 || busy}>{t("common.back")}</Button>
        {reviewing ? (
          <Button onClick={submit} loading={busy}>{t("af.submit")}</Button>
        ) : (
          <Button onClick={next}>{step === total - 1 ? t("af.reviewBtn") : q && !q.required && answers[q.id] === undefined ? t("af.skip") : t("af.next")}</Button>
        )}
      </div>
      <p className="mt-4 text-xs text-slate-500">{t("af.privacy")}</p>
    </div>
  );
}