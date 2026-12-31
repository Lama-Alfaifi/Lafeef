import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import type {
  Assessment, AssessmentResponse, Club, ClubActivity, ClubEvent, Recommendation, Role, WeeklyAnalytics,
} from "@/types";
import { adminDb } from "@/lib/firebase/admin";
import { env } from "@/lib/env";
import { generateStructured } from "@/lib/ai/client";
import { parseAiLanguage, withLanguage } from "@/lib/ai/language";
import { analysisSchema, generatedAssessmentSchema, validateAnalysisAgainstMetrics } from "@/lib/ai/schemas";
import { ANALYSIS_SYSTEM, buildAnalysisPrompt } from "@/lib/ai/prompts/analysis";
import { ASSESSMENT_SYSTEM, buildAssessmentPrompt } from "@/lib/ai/prompts/assessment";
import { commentsForLlm } from "@/lib/privacy/policy";
import { isAreaSupported, isStrengthSupported } from "@/lib/ai/verify";
import { computeWeeklyAnalytics } from "@/lib/analytics";
import { getIsoWeekId } from "@/utils/dates";
import { assessmentNewMessage, newRecommendationsMessage, reportReadyMessage } from "@/utils/notifyMessages";
import { improvementMessage } from "@/utils/recommendations";
import { safeNotify, type NotificationInput, type NotifyOptions } from "./notify";
import {
  acquireWeeklyOperation, assertCanCloseWeek, completeWeeklyOperation, deterministicAssessmentId,
  deterministicInsightId, deterministicRecommendationId, failWeeklyOperation, isValidIsoWeekId,
  skipWeeklyOperation, weeklyOperationId,
} from "./domain/weekly";
import { HttpError } from "./http";

type Doc<T> = T & { id: string };

export interface PipelineDeps {
  db?: Firestore;
  now?: () => number;
  minResponses?: number;
  generateStructured?: typeof generateStructured;
  notify?: (userIds: string | string[], input: NotificationInput, options?: NotifyOptions) => Promise<boolean>;
}

const resolveDeps = (deps: PipelineDeps = {}) => ({
  db: deps.db ?? adminDb(),
  now: deps.now ?? Date.now,
  minResponses: deps.minResponses ?? env.minResponses,
  generate: deps.generateStructured ?? generateStructured,
  notify: deps.notify ?? safeNotify,
});

async function listWhere<T>(db: Firestore, collection: string, field: string, value: string): Promise<Doc<T>[]> {
  const snap = await db.collection(collection).where(field, "==", value).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Doc<T>);
}

export async function approvedMemberIds(clubId: string, db: Firestore = adminDb()): Promise<string[]> {
  const snap = await db.collection("club_memberships").where("clubId", "==", clubId).where("status", "==", "approved").get();
  return snap.docs.map((d) => d.data().userId as string);
}

/* ------------------------------------------------------------------ */
/* Assessment generation                                              */
/* ------------------------------------------------------------------ */
export type GenerateResult =
  | { status: "created" | "exists"; id: string }
  | { status: "skipped" | "in_progress" | "cooldown"; reason: string; retryAfterMs?: number };

export async function generateAssessmentForClub(clubId: string, deps: PipelineDeps = {}): Promise<GenerateResult> {
  const { db, now, generate, notify } = resolveDeps(deps);
  const weekId = getIsoWeekId(new Date(now()));
  const lock = await acquireWeeklyOperation(db, { clubId, weekId, operation: "generation", now: now() });
  if (!lock.acquired) {
    if (lock.reason === "completed") {
      const id = String(lock.state.assessmentId ?? deterministicAssessmentId(clubId, weekId));
      return { status: "exists", id };
    }
    return { status: lock.reason, reason: lock.reason === "cooldown" ? "generation cooldown" : "generation already in progress", retryAfterMs: lock.retryAfterMs };
  }

  try {
    const clubSnap = await db.doc(`clubs/${clubId}`).get();
    if (!clubSnap.exists) {
      await skipWeeklyOperation(db, { clubId, weekId, operation: "generation", token: lock.token, outcome: "club_not_found", now: now() });
      return { status: "skipped", reason: "club not found" };
    }
    const club = { id: clubSnap.id, ...clubSnap.data() } as Club;
    if (club.status !== "active") {
      await skipWeeklyOperation(db, { clubId, weekId, operation: "generation", token: lock.token, outcome: "club_inactive", now: now() });
      return { status: "skipped", reason: "club inactive" };
    }
    const lang = parseAiLanguage(club.language);

    const existing = await db.collection("assessments").where("clubId", "==", clubId).where("weekId", "==", weekId).limit(1).get();
    if (!existing.empty) {
      const id = existing.docs[0]!.id;
      await completeWeeklyOperation(db, { clubId, weekId, operation: "generation", token: lock.token, outcome: "exists", now: now(), extra: { assessmentId: id } });
      return { status: "exists", id };
    }

    const members = await approvedMemberIds(clubId, db);
    if (members.length === 0) {
      await skipWeeklyOperation(db, { clubId, weekId, operation: "generation", token: lock.token, outcome: "no_approved_members", now: now() });
      return { status: "skipped", reason: "no approved members" };
    }

    const [activities, events, assessments, recs, analytics, category] = await Promise.all([
      listWhere<ClubActivity>(db, "activities", "clubId", clubId),
      listWhere<ClubEvent>(db, "events", "clubId", clubId),
      listWhere<Assessment>(db, "assessments", "clubId", clubId),
      listWhere<Recommendation>(db, "recommendations", "clubId", clubId),
      listWhere<WeeklyAnalytics>(db, "analytics", "clubId", clubId),
      db.doc(`categories/${club.categoryId}`).get(),
    ]);

    const recentAssessments = assessments.sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);
    const lastAnalytics = analytics.sort((a, b) => b.weekId.localeCompare(a.weekId))[0];
    const focus = recs
      .filter((r) => (r.status === "not_started" || r.status === "in_progress") && r.metricKey)
      .map((r) => {
        const m = lastAnalytics?.metrics.find((x) => x.metricKey === r.metricKey);
        return m ? { metricKey: m.metricKey, label: m.label, lastAverage: m.average } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    const existingKeys = [...new Set([
      ...analytics.flatMap((a) => a.metrics.map((m) => m.metricKey)),
      ...recentAssessments.flatMap((a) => a.questions.map((q) => q.metricKey).filter((k): k is string => !!k)),
    ])];

    const out = await generate({
      system: withLanguage(ASSESSMENT_SYSTEM, lang),
      ...(lang === "ar" ? { maxTokens: 3000 } : {}),
      prompt: buildAssessmentPrompt({
        clubName: club.name,
        category: (category.data()?.name as string) ?? "General",
        description: club.description,
        mission: club.mission,
        goals: club.goals,
        recentActivities: activities.sort((a, b) => b.occurredAt - a.occurredAt).slice(0, 5).map((a) => a.title),
        recentEvents: events.sort((a, b) => b.startsAt - a.startsAt).slice(0, 5).map((e) => e.title),
        previousQuestions: recentAssessments.flatMap((a) => a.questions.map((q) => q.text)),
        focusMetrics: focus,
        existingMetricKeys: existingKeys,
      }),
      schema: generatedAssessmentSchema,
    });

    const assessmentId = deterministicAssessmentId(clubId, weekId);
    const created = await db.runTransaction(async (tx) => {
      const ref = db.doc(`assessments/${assessmentId}`);
      const [deterministic, sameWeek] = await Promise.all([
        tx.get(ref),
        tx.get(db.collection("assessments").where("clubId", "==", clubId).where("weekId", "==", weekId).limit(1)),
      ]);
      if (deterministic.exists) return { id: assessmentId, created: false };
      if (!sameWeek.empty) return { id: sameWeek.docs[0]!.id, created: false };
      tx.set(ref, {
        clubId,
        weekId,
        status: "open",
        createdAt: now(),
        questions: out.questions.map((q, i) => ({ ...q, id: `q${i + 1}` })),
      });
      return { id: assessmentId, created: true };
    });

    await completeWeeklyOperation(db, {
      clubId, weekId, operation: "generation", token: lock.token,
      outcome: created.created ? "created" : "exists", now: now(), extra: { assessmentId: created.id },
    });
    if (created.created) {
      await notify(members, {
        type: "assessment_new",
        ...assessmentNewMessage(lang, club.name),
        link: "/assessment",
      }, { db, now: now(), dedupeKey: `assessment-created-${clubId}-${weekId}` });
    }
    return { status: created.created ? "created" : "exists", id: created.id };
  } catch (error) {
    await failWeeklyOperation(db, { clubId, weekId, operation: "generation", token: lock.token, outcome: "generation_failed", now: now() });
    throw error;
  }
}

export async function closeAssessment(
  clubId: string,
  weekId: string,
  options: { actorRole?: Role | "system"; actorId?: string; reason?: string; deps?: PipelineDeps } = {},
) {
  const { db, now } = resolveDeps(options.deps);
  assertCanCloseWeek({
    weekId,
    currentWeekId: getIsoWeekId(new Date(now())),
    actorRole: options.actorRole ?? "system",
    reason: options.reason,
  });
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(db.collection("assessments").where("clubId", "==", clubId).where("weekId", "==", weekId).limit(1));
    if (snap.empty) return false;
    const ref = snap.docs[0]!.ref;
    if (snap.docs[0]!.data().status !== "closed") tx.update(ref, { status: "closed" });
    tx.set(db.doc(`weekly_operations/${weeklyOperationId(clubId, weekId)}`), {
      clubId, weekId, closedAt: now(), closedBy: options.actorId ?? options.actorRole ?? "system",
      ...(options.reason ? { closeReason: options.reason.trim() } : {}), updatedAt: now(),
    }, { merge: true });
    return true;
  });
}

/* ------------------------------------------------------------------ */
/* Analytics + AI analysis                                            */
/* ------------------------------------------------------------------ */
export type AnalysisResult =
  | { status: "no_assessment" | "already_analyzed" | "in_progress" | "cooldown"; retryAfterMs?: number }
  | { status: "below_threshold"; responseCount: number; required: number }
  | { status: "ai_failed"; message: string }
  | { status: "done"; insights: number; recommendations: number };

export async function runAnalysisForClub(clubId: string, weekId: string, deps: PipelineDeps = {}): Promise<AnalysisResult> {
  const { db, now, minResponses, generate, notify } = resolveDeps(deps);
  if (!isValidIsoWeekId(weekId)) throw new HttpError(400, "Invalid week");
  const lock = await acquireWeeklyOperation(db, { clubId, weekId, operation: "analysis", now: now(), lockTtlMs: 10 * 60_000 });
  if (!lock.acquired) {
    if (lock.reason === "completed") {
      if (lock.state.analysisOutcome === "below_threshold") {
        return {
          status: "below_threshold",
          responseCount: Number(lock.state.analysisResponseCount ?? 0),
          required: Number(lock.state.analysisRequired ?? minResponses),
        };
      }
      return { status: "already_analyzed" };
    }
    return { status: lock.reason, retryAfterMs: lock.retryAfterMs };
  }

  try {
    const aSnap = await db.collection("assessments").where("clubId", "==", clubId).where("weekId", "==", weekId).limit(1).get();
    if (aSnap.empty) {
      await skipWeeklyOperation(db, { clubId, weekId, operation: "analysis", token: lock.token, outcome: "no_assessment", now: now() });
      return { status: "no_assessment" };
    }
    const assessment = { id: aSnap.docs[0]!.id, ...aSnap.docs[0]!.data() } as Assessment;

    // Adopt legacy insights as the completion marker.
    const existingInsights = await db.collection("insights").where("clubId", "==", clubId).where("weekId", "==", weekId).limit(1).get();
    if (!existingInsights.empty) {
      await completeWeeklyOperation(db, { clubId, weekId, operation: "analysis", token: lock.token, outcome: "legacy_insights", now: now() });
      return { status: "already_analyzed" };
    }

    const clubSnap = await db.doc(`clubs/${clubId}`).get();
    if (!clubSnap.exists) {
      await skipWeeklyOperation(db, { clubId, weekId, operation: "analysis", token: lock.token, outcome: "club_not_found", now: now() });
      return { status: "no_assessment" };
    }
    const club = { id: clubSnap.id, ...clubSnap.data() } as Club;
    const lang = parseAiLanguage(club.language);
    const categorySnap = await db.doc(`categories/${club.categoryId}`).get();
    const categoryName = (categorySnap.data()?.name as string | undefined) ?? "General";

    const [respSnap, members, history, existingAnalytics] = await Promise.all([
      db.collection("assessment_responses").where("assessmentId", "==", assessment.id).get(),
      approvedMemberIds(clubId, db),
      listWhere<WeeklyAnalytics>(db, "analytics", "clubId", clubId),
      db.doc(`analytics/${clubId}_${weekId}`).get(),
    ]);
    const responses = respSnap.docs.map((d) => d.data() as AssessmentResponse);
    const past = history.filter((h) => h.weekId < weekId).sort((a, b) => a.weekId.localeCompare(b.weekId));

    const computed = computeWeeklyAnalytics({
      clubId, weekId, questions: assessment.questions, responses,
      eligibleMembers: members.length, previous: past.at(-1) ?? null, minResponses, now: now(),
    });
    const analyticsRef = db.doc(`analytics/${clubId}_${weekId}`);
    await analyticsRef.set({ ...computed, report: existingAnalytics.data()?.report ?? null });

    if (computed.belowThreshold) {
      const extra = { analysisResponseCount: computed.responseCount, analysisRequired: minResponses };
      if (assessment.status === "closed") {
        await completeWeeklyOperation(db, { clubId, weekId, operation: "analysis", token: lock.token, outcome: "below_threshold", now: now(), extra });
      } else {
        await skipWeeklyOperation(db, { clubId, weekId, operation: "analysis", token: lock.token, outcome: "below_threshold_open", now: now() });
      }
      return { status: "below_threshold", responseCount: computed.responseCount, required: minResponses };
    }

    // Release qualitative input only when the privacy threshold is met.
    const textIds = assessment.questions.filter((q) => q.type === "short_answer").map((q) => q.id);
    const userDocs = responses.length ? await db.getAll(...responses.map((r) => db.doc(`users/${r.userId}`))) : [];
    const names = userDocs.map((u) => String(u.data()?.name ?? "")).filter(Boolean);
    const { comments, respondentCount: commentRespondents } = commentsForLlm(responses, textIds, names, minResponses);

    const allRecs = await listWhere<Recommendation>(db, "recommendations", "clubId", clubId);
    const openRecs = allRecs.filter((r) => r.status === "not_started" || r.status === "in_progress");

    let out;
    try {
      out = await generate({
        system: withLanguage(ANALYSIS_SYSTEM, lang),
        schema: analysisSchema,
        maxTokens: lang === "ar" ? 4500 : 3000,
        prompt: buildAnalysisPrompt({
          clubName: club.name, category: categoryName, weekId,
          responseCount: computed.responseCount, responseRate: computed.responseRate,
          overallSatisfaction: computed.overallSatisfaction,
          metrics: computed.metrics.map((m) => ({
            metricKey: m.metricKey, label: m.label, average: m.average, responseCount: m.responseCount,
            change: computed.trends[m.metricKey]?.change, direction: computed.trends[m.metricKey]?.direction,
            history: past.slice(-4).flatMap((p) => {
              const pm = p.metrics.find((x) => x.metricKey === m.metricKey);
              return pm ? [{ weekId: p.weekId, average: pm.average }] : [];
            }),
          })),
          comments,
          openRecommendations: openRecs.map((r) => ({ metricKey: r.metricKey, recommendation: r.recommendation, status: r.status })),
        }),
      });
      const problems = validateAnalysisAgainstMetrics(out, computed.metrics.map((m) => m.metricKey));
      if (problems.length) throw new Error(problems.join("; "));
    } catch (error) {
      console.error("AI analysis failed", error);
      await failWeeklyOperation(db, { clubId, weekId, operation: "analysis", token: lock.token, outcome: "ai_failed", now: now() });
      return { status: "ai_failed", message: "Metrics were saved, but the AI analysis could not be completed. Try again later." };
    }

    const themes = comments.length
      ? out.feedback_themes.filter((theme) => theme.mentions >= 2 && theme.mentions <= commentRespondents)
      : [];
    const hasThemes = themes.length > 0;
    const strengths = out.strengths.filter((s) => isStrengthSupported(s, computed.metrics, computed.trends));
    const areas = out.areas_for_improvement
      .map((a, index) => ({ a, index }))
      .filter(({ a }) => isAreaSupported(a, computed.metrics, computed.trends, hasThemes));

    const avgOf = (k: string) => computed.metrics.find((m) => m.metricKey === k)?.average;
    const completedAt = now();
    const results: { recommendationId: string; title: string; body: string }[] = [];
    let recCount = 0;

    const committed = await db.runTransaction(async (tx) => {
      const stateRef = db.doc(`weekly_operations/${weeklyOperationId(clubId, weekId)}`);
      const stateSnap = await tx.get(stateRef);
      if (stateSnap.data()?.analysisLockToken !== lock.token) return false;

      const mkInsight = (kind: "strength" | "area_for_improvement", f: (typeof strengths)[number], index: number) => {
        const id = deterministicInsightId(clubId, weekId, kind, index);
        tx.set(db.doc(`insights/${id}`), {
          clubId, weekId, kind, title: f.title, description: f.description,
          supportingMetrics: f.metricKeys.flatMap((k) => (avgOf(k) === undefined ? [] : [{ metricKey: k, value: avgOf(k)! }])),
          evidenceType: f.evidenceType ?? null, createdAt: completedAt,
        });
        return id;
      };
      strengths.forEach((s, index) => mkInsight("strength", s, index));
      const areaInsightId = new Map<number, { id: string; metricKey?: string }>();
      areas.forEach(({ a, index }, position) => {
        areaInsightId.set(index, { id: mkInsight("area_for_improvement", a, position), metricKey: a.metricKeys[0] });
      });

      const openKeys = new Set(openRecs.map((r) => r.metricKey).filter(Boolean));
      out.recommendations.forEach((r, index) => {
        const target = areaInsightId.get(r.improvementIndex);
        if (!target) return;
        if (target.metricKey && openKeys.has(target.metricKey)) return;
        const id = deterministicRecommendationId(clubId, weekId, index);
        tx.set(db.doc(`recommendations/${id}`), {
          clubId, insightId: target.id, metricKey: target.metricKey ?? null,
          problem: r.problem, evidence: r.evidence, recommendation: r.recommendation, expectedGoal: r.expectedGoal,
          status: "not_started", baselineValue: target.metricKey ? avgOf(target.metricKey) ?? null : null,
          createdAt: completedAt, updatedAt: completedAt,
        });
        recCount++;
      });

      for (const r of allRecs) {
        if (r.status !== "completed" || r.measuredNotifiedAt || !r.metricKey || r.valueAtCompletion === undefined || !r.completedWeekId) continue;
        if (r.completedWeekId >= weekId) continue;
        const metric = computed.metrics.find((m) => m.metricKey === r.metricKey);
        if (!metric) continue;
        results.push({ recommendationId: r.id, ...improvementMessage(metric.label, r.valueAtCompletion, metric.average, lang) });
        tx.update(db.doc(`recommendations/${r.id}`), { measuredNotifiedAt: completedAt });
      }

      tx.update(analyticsRef, { report: { executiveSummary: out.executive_summary, themes } });
      tx.set(stateRef, {
        clubId, weekId,
        analysisStatus: "completed",
        analysisLockToken: null,
        analysisLockExpiresAt: null,
        analysisCooldownUntil: null,
        analysisCompletedAt: completedAt,
        analysisOutcome: "done",
        analysisInsightCount: strengths.length + areas.length,
        analysisRecommendationCount: recCount,
        updatedAt: completedAt,
      }, { merge: true });
      return true;
    });

    if (!committed) return { status: "in_progress" };

    if (club.presidentId) {
      await notify(club.presidentId, {
        type: "report_ready", ...reportReadyMessage(lang, club.name, weekId), link: "/president/insights",
      }, { db, now: now(), dedupeKey: `report-ready-${clubId}-${weekId}` });
      for (const m of results) {
        await notify(club.presidentId, { type: "recommendation_result", title: m.title, body: m.body, link: "/president/recommendations" },
          { db, now: now(), dedupeKey: `recommendation-result-${m.recommendationId}-${weekId}` });
      }
      if (recCount) {
        await notify(club.presidentId, {
          type: "recommendation_new", ...newRecommendationsMessage(lang, recCount), link: "/president/recommendations",
        }, { db, now: now(), dedupeKey: `recommendations-new-${clubId}-${weekId}` });
      }
    }
    return { status: "done", insights: strengths.length + areas.length, recommendations: recCount };
  } catch (error) {
    await failWeeklyOperation(db, { clubId, weekId, operation: "analysis", token: lock.token, outcome: "analysis_failed", now: now() });
    throw error;
  }
}
