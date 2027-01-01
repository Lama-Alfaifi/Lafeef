import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import type {
  Assessment, AssessmentResponse, Club, ClubActivity, ClubEvent, Recommendation, Role, WeeklyAnalytics,
} from "@/types";
import { adminDb } from "@/lib/firebase/admin";
import { env } from "@/lib/env";
import { generateStructured, type LlmCallMeta } from "@/lib/ai/client";
import { parseAiLanguage, withLanguage } from "@/lib/ai/language";
import { analysisSchema, generatedAssessmentSchema } from "@/lib/ai/schemas";
import { ANALYSIS_SYSTEM, buildAnalysisPromptWithMeta } from "@/lib/ai/prompts/analysis";
import { resolveLlmConfig } from "@/lib/ai/config";
import { ASSESSMENT_SYSTEM, buildAssessmentPrompt } from "@/lib/ai/prompts/assessment";
import { commentsForLlm } from "@/lib/privacy/policy";
import { verifyAnalysisOutput, verifyGeneratedAssessment, type VerificationReport } from "@/lib/ai/verify";
import { computeWeeklyAnalytics } from "@/lib/analytics";
import { getIsoWeekId } from "@/utils/dates";
import { assessmentNewMessage, newRecommendationsMessage, reportReadyMessage } from "@/utils/notifyMessages";
import { improvementMessage, measurementWindow } from "@/utils/recommendations";
import { isDuplicateRecommendation } from "@/utils/recommendationDedupe";
import { addWeeksToWeekId } from "@/utils/dates";
import { TREND_DELTA } from "@/utils/constants";
import { queueNotificationsTx, safeProcessNotifications, type NotificationInput, type NotifyOptions } from "./notify";
import {
  acquireWeeklyOperation, assertCanCloseWeek, completeWeeklyOperation, deterministicAssessmentId,
  deterministicInsightId, deterministicRecommendationId, failWeeklyOperation, heartbeatWeeklyOperation,
  isValidIsoWeekId, skipWeeklyOperation, weeklyOperationId, withLockHeartbeat,
} from "./domain/weekly";
import { HttpError } from "./http";
import { chunk } from "@/lib/pagination";
import { queryPage, scanAll, type SortField } from "./pagination";
import {
  COLLECTION_SCHEMAS, assertValidDoc, parseFirestoreDoc, parseFirestoreDocs,
  type CoreCollection,
} from "@/lib/data/schemas";

type Doc<T> = T & { id: string };

export interface PipelineDeps {
  db?: Firestore;
  now?: () => number;
  minResponses?: number;
  generateStructured?: typeof generateStructured;
  heartbeatIntervalMs?: number;
  notify?: (userIds: string | string[], input: NotificationInput, options?: NotifyOptions) => Promise<boolean>;
}

const resolveDeps = (deps: PipelineDeps = {}) => ({
  db: deps.db ?? adminDb(),
  now: deps.now ?? Date.now,
  minResponses: deps.minResponses ?? env.minResponses,
  generate: deps.generateStructured ?? generateStructured,
  notify: deps.notify ?? null,
  heartbeatIntervalMs: deps.heartbeatIntervalMs,
});

/** Lock TTL covering the worst-case LLM call (attempts x timeout + backoff). */
function aiLockTtlMs(): number {
  const config = resolveLlmConfig();
  const worst = (config.maxRetries + 1) * (config.timeoutMs + config.retryMaxMs) + 120_000;
  return Math.min(30 * 60_000, Math.max(5 * 60_000, worst));
}

/**
 * Bounded club-scoped read. With `limit`, only the newest rows are fetched
 * (generation prompts need recents, not history); without it, rows are
 * scanned in chunks up to the scan cap. Invalid legacy docs are skipped.
 */
async function listWhere<T>(
  db: Firestore, collection: CoreCollection, field: string, value: string,
  opts: { sort: SortField[]; limit?: number },
): Promise<Doc<T>[]> {
  const query = db.collection(collection).where(field, "==", value);
  const docs = opts.limit
    ? (await queryPage(query, opts.sort, { limit: opts.limit, cursor: null })).docs
    : await scanAll(query, opts.sort);
  return parseFirestoreDocs<Doc<T>>(
    collection, COLLECTION_SCHEMAS[collection],
    docs.map((d) => ({ id: d.id, data: d.data() })),
  );
}

function parseClub(snap: { id: string; exists: boolean; data: () => unknown }): Club | null {
  return snap.exists
    ? parseFirestoreDoc<Club>("clubs", COLLECTION_SCHEMAS.clubs, snap.id, snap.data())
    : null;
}

export async function approvedMemberIds(clubId: string, db: Firestore = adminDb()): Promise<string[]> {
  const docs = await scanAll(
    db.collection("club_memberships").where("clubId", "==", clubId).where("status", "==", "approved"),
    [{ field: "requestedAt" }],
  );
  return parseFirestoreDocs<{ userId: string }>(
    "club_memberships", COLLECTION_SCHEMAS.club_memberships,
    docs.map((d) => ({ id: d.id, data: d.data() })),
  ).map((m) => m.userId);
}

/* ------------------------------------------------------------------ */
/* Assessment generation                                              */
/* ------------------------------------------------------------------ */
export type GenerateResult =
  | { status: "created" | "exists"; id: string }
  | { status: "skipped" | "in_progress" | "cooldown"; reason: string; retryAfterMs?: number };

export async function generateAssessmentForClub(clubId: string, deps: PipelineDeps = {}): Promise<GenerateResult> {
  const { db, now, generate, notify, heartbeatIntervalMs } = resolveDeps(deps);
  const weekId = getIsoWeekId(new Date(now()));
  const lockTtlMs = aiLockTtlMs();
  const lock = await acquireWeeklyOperation(db, { clubId, weekId, operation: "generation", now: now(), lockTtlMs });
  if (!lock.acquired) {
    if (lock.reason === "completed") {
      const id = String(lock.state.assessmentId ?? deterministicAssessmentId(clubId, weekId));
      return { status: "exists", id };
    }
    return { status: lock.reason, reason: lock.reason === "cooldown" ? "generation cooldown" : "generation already in progress", retryAfterMs: lock.retryAfterMs };
  }

  let generationMeta: LlmCallMeta | undefined;
  try {
    const clubSnap = await db.doc(`clubs/${clubId}`).get();
    const club = parseClub(clubSnap);
    if (!club) {
      await skipWeeklyOperation(db, { clubId, weekId, operation: "generation", token: lock.token, outcome: clubSnap.exists ? "invalid_club_data" : "club_not_found", now: now() });
      return { status: "skipped", reason: clubSnap.exists ? "invalid club data" : "club not found" };
    }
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
      // Prompts only need recents; analytics keys come from the last ~2 years.
      listWhere<ClubActivity>(db, "activities", "clubId", clubId, { sort: [{ field: "occurredAt", direction: "desc" }], limit: 20 }),
      listWhere<ClubEvent>(db, "events", "clubId", clubId, { sort: [{ field: "startsAt", direction: "desc" }], limit: 20 }),
      listWhere<Assessment>(db, "assessments", "clubId", clubId, { sort: [{ field: "createdAt", direction: "desc" }], limit: 10 }),
      listWhere<Recommendation>(db, "recommendations", "clubId", clubId, { sort: [{ field: "createdAt", direction: "desc" }] }),
      listWhere<WeeklyAnalytics>(db, "analytics", "clubId", clubId, { sort: [{ field: "weekId", direction: "desc" }], limit: 104 }),
      db.doc(`categories/${club.categoryId}`).get(),
    ]);

    const recentAssessments = assessments.sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);
    const lastAnalytics = analytics.sort((a, b) => b.weekId.localeCompare(a.weekId))[0];
    const focusByKey = new Map<string, { metricKey: string; label: string; lastAverage: number }>();
    for (const r of recs) {
      if ((r.status !== "not_started" && r.status !== "in_progress") || !r.metricKey) continue;
      if (focusByKey.has(r.metricKey)) continue;
      const m = lastAnalytics?.metrics.find((x) => x.metricKey === r.metricKey);
      focusByKey.set(r.metricKey, {
        metricKey: r.metricKey,
        label: m?.label ?? r.metricKey,
        lastAverage: m?.average ?? r.baselineValue ?? 0,
      });
    }
    const focus = [...focusByKey.values()];
    const existingKeys = [...new Set([
      ...analytics.flatMap((a) => [
        ...a.metrics.map((m) => m.metricKey),
        ...(a.choiceResults ?? []).flatMap((c) => (c.metricKey ? [c.metricKey] : [])),
      ]),
      ...recentAssessments.flatMap((a) => a.questions.map((q) => q.metricKey).filter((k): k is string => !!k)),
    ])];

    const generationLockAlive = await heartbeatWeeklyOperation(db, {
      clubId, weekId, operation: "generation", token: lock.token, now: now(), lockTtlMs, checkpoint: "ai_started",
    });
    if (!generationLockAlive) return { status: "in_progress", reason: "generation lock lost to another runner" };
    const out = await withLockHeartbeat(db,
      { clubId, weekId, operation: "generation", token: lock.token, lockTtlMs },
      () => generate({
      onMeta: (meta) => { generationMeta = meta; },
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
      }),
      { intervalMs: heartbeatIntervalMs, now });
    const assessmentProblems = verifyGeneratedAssessment(out, {
      focusMetricKeys: focus.map((f) => f.metricKey),
      existingMetricKeys: existingKeys,
      previousQuestions: recentAssessments.flatMap((a) => a.questions.map((q) => q.text)),
      language: lang,
    });
    if (assessmentProblems.length) throw new Error(`Generated assessment failed verification: ${assessmentProblems.join(", ")}`);

    const assessmentId = deterministicAssessmentId(clubId, weekId);
    const created = await db.runTransaction(async (tx) => {
      const ref = db.doc(`assessments/${assessmentId}`);
      const [deterministic, sameWeek, stateSnap] = await Promise.all([
        tx.get(ref),
        tx.get(db.collection("assessments").where("clubId", "==", clubId).where("weekId", "==", weekId).limit(1)),
        tx.get(db.doc(`weekly_operations/${weeklyOperationId(clubId, weekId)}`)),
      ]);
      if (deterministic.exists) return { id: assessmentId, created: false, lockLost: false, queued: [] as string[] };
      if (!sameWeek.empty) return { id: sameWeek.docs[0]!.id, created: false, lockLost: false, queued: [] as string[] };
      // Never write after losing the lock: another runner owns this week now.
      if (stateSnap.data()?.generationLockToken !== lock.token) {
        return { id: assessmentId, created: false, lockLost: true, queued: [] as string[] };
      }
      // Queue member notifications in the same transaction as the assessment.
      const queued = notify ? [] : await queueNotificationsTx(tx, db, members, {
        type: "assessment_new",
        ...assessmentNewMessage(lang, club.name),
        link: "/assessment",
      }, { dedupeKey: `assessment-created-${clubId}-${weekId}`, now: now() });
      const assessmentDoc = {
        clubId,
        weekId,
        status: "open",
        createdAt: now(),
        // Participation denominator frozen at open; later joins/leaves do not move it.
        eligibleMembersSnapshot: members.length,
        eligibleSnapshotAt: now(),
        eligibleSnapshotSource: "at_open",
        questions: out.questions.map((q, i) => ({ ...q, id: `q${i + 1}` })),
      };
      assertValidDoc("assessments", COLLECTION_SCHEMAS.assessments, assessmentId, assessmentDoc);
      tx.set(ref, assessmentDoc);
      return { id: assessmentId, created: true, lockLost: false, queued };
    });

    if (created.lockLost) return { status: "in_progress", reason: "generation lock lost to another runner" };
    await completeWeeklyOperation(db, {
      clubId, weekId, operation: "generation", token: lock.token,
      outcome: created.created ? "created" : "exists", now: now(), extra: { assessmentId: created.id, ...(generationMeta ? { generationAiUsage: generationMeta } : {}) },
    });
    if (created.created && notify) {
      await notify(members, {
        type: "assessment_new",
        ...assessmentNewMessage(lang, club.name),
        link: "/assessment",
      }, { db, now: now(), dedupeKey: `assessment-created-${clubId}-${weekId}` });
    } else if (created.queued.length) {
      await safeProcessNotifications(db, { now: now(), ids: created.queued });
    }
    return { status: created.created ? "created" : "exists", id: created.id };
  } catch (error) {
    await failWeeklyOperation(db, { clubId, weekId, operation: "generation", token: lock.token, outcome: "generation_failed", now: now(), extra: generationMeta ? { generationAiUsage: generationMeta } : undefined });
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
    const stateRef = db.doc(`weekly_operations/${weeklyOperationId(clubId, weekId)}`);
    const [snap, stateSnap] = await Promise.all([
      tx.get(db.collection("assessments").where("clubId", "==", clubId).where("weekId", "==", weekId).limit(1)),
      tx.get(stateRef),
    ]);
    const closeAttempts = Number(stateSnap.data()?.closeAttempts ?? 0) + 1;
    if (snap.empty) {
      tx.set(stateRef, {
        clubId, weekId, closeStatus: "completed", closeOutcome: "no_assessment",
        closeAttempts, closeLastAttemptAt: now(), updatedAt: now(),
      }, { merge: true });
      return false;
    }
    const ref = snap.docs[0]!.ref;
    const assessmentData = snap.docs[0]!.data();
    const alreadyClosed = assessmentData.status === "closed";
    const patch: Record<string, unknown> = {};
    if (!alreadyClosed) patch.status = "closed";
    if (typeof assessmentData.eligibleMembersSnapshot !== "number") {
      // Legacy assessment without an at-open snapshot: freeze at close.
      const members = await tx.get(
        db.collection("club_memberships").where("clubId", "==", clubId).where("status", "==", "approved"),
      );
      patch.eligibleMembersSnapshot = members.size;
      patch.eligibleSnapshotAt = now();
      patch.eligibleSnapshotSource = "at_close_legacy";
    }
    if (Object.keys(patch).length) tx.update(ref, patch);
    tx.set(stateRef, {
      clubId, weekId, closedAt: now(), closedBy: options.actorId ?? options.actorRole ?? "system",
      closeStatus: "completed", closeOutcome: alreadyClosed ? "already_closed" : "closed",
      closeAttempts, closeLastAttemptAt: now(),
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
  | { status: "done"; insights: number; recommendations: number; verification?: VerificationReport };

export async function runAnalysisForClub(clubId: string, weekId: string, deps: PipelineDeps = {}): Promise<AnalysisResult> {
  const { db, now, minResponses, generate, notify, heartbeatIntervalMs } = resolveDeps(deps);
  if (!isValidIsoWeekId(weekId)) throw new HttpError(400, "Invalid week");
  const lockTtlMs = aiLockTtlMs();
  const lock = await acquireWeeklyOperation(db, { clubId, weekId, operation: "analysis", now: now(), lockTtlMs });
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
    const assessment = parseFirestoreDoc<Assessment>(
      "assessments", COLLECTION_SCHEMAS.assessments, aSnap.docs[0]!.id, aSnap.docs[0]!.data(),
    );
    if (!assessment) {
      await skipWeeklyOperation(db, { clubId, weekId, operation: "analysis", token: lock.token, outcome: "invalid_assessment_data", now: now() });
      return { status: "no_assessment" };
    }

    // Adopt legacy insights as the completion marker.
    const existingInsights = await db.collection("insights").where("clubId", "==", clubId).where("weekId", "==", weekId).limit(1).get();
    if (!existingInsights.empty) {
      await completeWeeklyOperation(db, { clubId, weekId, operation: "analysis", token: lock.token, outcome: "legacy_insights", now: now() });
      return { status: "already_analyzed" };
    }

    const clubSnap = await db.doc(`clubs/${clubId}`).get();
    const club = parseClub(clubSnap);
    if (!club) {
      await skipWeeklyOperation(db, { clubId, weekId, operation: "analysis", token: lock.token, outcome: clubSnap.exists ? "invalid_club_data" : "club_not_found", now: now() });
      return { status: "no_assessment" };
    }
    const lang = parseAiLanguage(club.language);
    const categorySnap = await db.doc(`categories/${club.categoryId}`).get();
    const categoryName = (categorySnap.data()?.name as string | undefined) ?? "General";

    const [respSnap, members, history, existingAnalytics] = await Promise.all([
      scanAll(db.collection("assessment_responses").where("assessmentId", "==", assessment.id), [{ field: "submittedAt" }]),
      approvedMemberIds(clubId, db),
      listWhere<WeeklyAnalytics>(db, "analytics", "clubId", clubId, { sort: [{ field: "weekId", direction: "desc" }], limit: 104 }),
      db.doc(`analytics/${clubId}_${weekId}`).get(),
    ]);
    const responses = parseFirestoreDocs<AssessmentResponse>(
      "assessment_responses", COLLECTION_SCHEMAS.assessment_responses,
      respSnap.map((d) => ({ id: d.id, data: d.data() })),
    );
    const past = history.filter((h) => h.weekId < weekId).sort((a, b) => a.weekId.localeCompare(b.weekId));

    // Denominator: frozen snapshot wins; legacy rows freeze once, labelled as estimates.
    const parsedExisting = existingAnalytics.exists
      ? parseFirestoreDoc<WeeklyAnalytics>(
          "analytics", COLLECTION_SCHEMAS.analytics, existingAnalytics.id, existingAnalytics.data())
      : null;
    const legacyEligible = parsedExisting?.eligibleMembers;
    const denominator = typeof assessment.eligibleMembersSnapshot === "number"
      ? {
          eligibleMembers: assessment.eligibleMembersSnapshot,
          source: assessment.eligibleSnapshotSource ?? "at_open" as const,
          snapshotAt: assessment.eligibleSnapshotAt,
        }
      : typeof legacyEligible === "number"
        ? { eligibleMembers: legacyEligible, source: "legacy_analytics" as const, snapshotAt: undefined }
        : { eligibleMembers: members.length, source: "legacy_analysis_estimate" as const, snapshotAt: now() };
    if (typeof assessment.eligibleMembersSnapshot !== "number") {
      await db.doc(`assessments/${assessment.id}`).update({
        eligibleMembersSnapshot: denominator.eligibleMembers,
        eligibleSnapshotAt: denominator.snapshotAt ?? now(),
        eligibleSnapshotSource: denominator.source,
      });
    }
    const computed = computeWeeklyAnalytics({
      clubId, weekId, questions: assessment.questions, responses,
      eligibleMembers: denominator.eligibleMembers,
      denominatorSource: denominator.source,
      denominatorSnapshotAt: denominator.snapshotAt,
      previousWeeks: past, minResponses, now: now(),
    });
    const analyticsRef = db.doc(`analytics/${clubId}_${weekId}`);
    const analyticsDoc = { ...computed, report: parsedExisting?.report ?? null };
    assertValidDoc("analytics", COLLECTION_SCHEMAS.analytics, analyticsRef.id, analyticsDoc);
    await analyticsRef.set(analyticsDoc);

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
    const respondentIds = [...new Set(responses.map((r) => r.userId))];
    const userDocs = (await Promise.all(
      chunk(respondentIds, 100).map((ids) => db.getAll(...ids.map((id) => db.doc(`users/${id}`)))),
    )).flat();
    const names = userDocs.map((u) => String(u.data()?.name ?? "")).filter(Boolean);
    const llmConfig = resolveLlmConfig();
    const { comments, respondentCount: commentRespondents } = commentsForLlm(responses, textIds, names, minResponses, {
      maxComments: llmConfig.maxComments, maxCommentChars: llmConfig.maxCommentChars,
    });

    const allRecs = await listWhere<Recommendation>(db, "recommendations", "clubId", clubId, { sort: [{ field: "createdAt", direction: "desc" }] });
    const openRecs = allRecs.filter((r) => r.status === "not_started" || r.status === "in_progress");

    const builtPrompt = buildAnalysisPromptWithMeta({
      clubName: club.name, category: categoryName, weekId,
      responseCount: computed.responseCount, responseRate: computed.responseRate,
      overallSatisfaction: computed.overallSatisfaction,
      metrics: computed.metrics.map((m) => ({
        metricKey: m.metricKey, label: m.label, average: m.average, responseCount: m.responseCount,
        change: computed.trends[m.metricKey]?.change, direction: computed.trends[m.metricKey]?.direction,
        previousWeekId: computed.trends[m.metricKey]?.previousWeekId,
        gapWeeks: computed.trends[m.metricKey]?.gapWeeks,
        history: past.slice(-4).flatMap((p) => {
          const pm = p.metrics.find((x) => x.metricKey === m.metricKey);
          return pm ? [{ weekId: p.weekId, average: pm.average }] : [];
        }),
      })),
      choiceResults: computed.choiceResults,
      comments,
      openRecommendations: openRecs.map((r) => ({ metricKey: r.metricKey, recommendation: r.recommendation, status: r.status })),
    });
    const analysisLockAlive = await heartbeatWeeklyOperation(db, {
      clubId, weekId, operation: "analysis", token: lock.token, now: now(), lockTtlMs, checkpoint: "ai_started",
    });
    if (!analysisLockAlive) return { status: "in_progress" };
    let analysisMeta: LlmCallMeta | undefined;
    let rawOut;
    try {
      rawOut = await withLockHeartbeat(db,
        { clubId, weekId, operation: "analysis", token: lock.token, lockTtlMs },
        () => generate({
        onMeta: (meta) => { analysisMeta = meta; },
        system: withLanguage(ANALYSIS_SYSTEM, lang),
        schema: analysisSchema,
        maxTokens: lang === "ar" ? 4500 : 3000,
        prompt: builtPrompt.prompt,
        }),
        { intervalMs: heartbeatIntervalMs, now });
    } catch (error) {
      console.error("AI analysis failed", error);
      await failWeeklyOperation(db, { clubId, weekId, operation: "analysis", token: lock.token, outcome: "ai_failed", now: now(), extra: analysisMeta ? { analysisAiUsage: analysisMeta } : undefined });
      return { status: "ai_failed", message: "Metrics were saved, but the AI analysis could not be completed. Try again later." };
    }

    const { output: out, report: verification } = verifyAnalysisOutput(rawOut, {
      metrics: computed.metrics,
      trends: computed.trends,
      responseCount: computed.responseCount,
      responseRate: computed.responseRate,
      eligibleMembers: computed.eligibleMembers,
      overallSatisfaction: computed.overallSatisfaction,
      weekId,
      commentRespondents,
      commentsIncluded: builtPrompt.commentsIncluded,
      comments,
      historyAverages: past.slice(-4).flatMap((p) => p.metrics.map((m) => m.average)),
      choiceResults: computed.choiceResults,
      existingRecommendations: allRecs
        .filter((r) => r.status !== "dismissed")
        .map((r) => ({ recommendation: r.recommendation, metricKey: r.metricKey, status: r.status })),
      fallbackSummary: lang === "ar"
        ? `تحليل الأسبوع ${weekId} مبني على ${computed.responseCount} ردود مجمعة.`
        : `Analysis for ${weekId} is based on ${computed.responseCount} aggregated responses.`,
    });
    if (verification.reasons.length) {
      console.info(JSON.stringify({ event: "ai_output_verification", clubId, weekId, ...verification }));
    }
    const themes = out.feedback_themes;
    const strengths = out.strengths;
    const areas = out.areas_for_improvement.map((a, index) => ({ a, index }));

    const avgOf = (k: string) => computed.metrics.find((m) => m.metricKey === k)?.average;
    const completedAt = now();
    const results: { recommendationId: string; title: string; body: string }[] = [];
    let recCount = 0;

    // Plan all writes first so notification queueing (reads + writes) can run
    // inside the same transaction before the other writes.
    type PlannedWrite = { path: string; data: Record<string, unknown>; update?: boolean };
    const planned: PlannedWrite[] = [];
    const insightWrite = (kind: "strength" | "area_for_improvement", f: (typeof strengths)[number], index: number) => {
      const id = deterministicInsightId(clubId, weekId, kind, index);
      planned.push({
        path: `insights/${id}`,
        data: {
          clubId, weekId, kind, title: f.title, description: f.description,
          supportingMetrics: f.metricKeys.flatMap((k) => (avgOf(k) === undefined ? [] : [{ metricKey: k, value: avgOf(k)! }])),
          evidenceType: f.evidenceType ?? null, createdAt: completedAt,
        },
      });
      return id;
    };
    strengths.forEach((strength, index) => insightWrite("strength", strength, index));
    const areaInsightId = new Map<number, { id: string; metricKey?: string }>();
    areas.forEach(({ a, index }, position) => {
      areaInsightId.set(index, { id: insightWrite("area_for_improvement", a, position), metricKey: a.metricKeys[0] });
    });
    const plannedRecs: { recommendation: string; metricKey?: string }[] = [];
    out.recommendations.forEach((r, index) => {
      const target = areaInsightId.get(r.improvementIndex);
      if (!target) return;
      const candidate = { recommendation: r.recommendation, metricKey: target.metricKey };
      if (isDuplicateRecommendation(candidate, [
        ...allRecs.map((x) => ({ recommendation: x.recommendation, metricKey: x.metricKey, status: x.status })),
        ...plannedRecs,
      ])) return;
      plannedRecs.push(candidate);
      const baselineValue = target.metricKey ? avgOf(target.metricKey) ?? null : null;
      planned.push({
        path: `recommendations/${deterministicRecommendationId(clubId, weekId, index)}`,
        data: {
          clubId, insightId: target.id, metricKey: target.metricKey ?? null,
          problem: r.problem, evidence: r.evidence, recommendation: r.recommendation, expectedGoal: r.expectedGoal,
          status: "not_started",
          // Baseline, target and measurement window freeze at creation.
          baselineValue,
          baselineWeekId: weekId,
          targetValue: baselineValue === null ? null
            : Math.min(5, Math.round((baselineValue + TREND_DELTA) * 100) / 100),
          measurementWeekId: addWeeksToWeekId(weekId, 2),
          measurementDeadlineWeekId: addWeeksToWeekId(weekId, 4),
          measurementStatus: baselineValue === null ? "not_applicable" : "pending",
          createdAt: completedAt, updatedAt: completedAt,
        },
      });
      recCount++;
    });
    for (const r of allRecs) {
      if (r.status !== "completed" || !r.metricKey || !r.completedWeekId) continue;
      const baseline = r.baselineValue ?? r.valueAtCompletion;
      if (baseline === undefined || baseline === null) continue;
      const window = measurementWindow(r);
      if (r.measuredValue === undefined && weekId > window.deadlineWeekId
        && r.measurementStatus !== "expired") {
        planned.push({
          path: `recommendations/${r.id}`,
          data: { measurementStatus: "expired" }, update: true,
        });
        continue;
      }
      if (r.measuredNotifiedAt || r.measuredValue !== undefined) continue;
      // Only the fixed window counts; later weeks never move the result.
      if (weekId < window.measurementWeekId || weekId > window.deadlineWeekId) continue;
      if (r.completedWeekId >= weekId) continue;
      const metric = computed.metrics.find((m) => m.metricKey === r.metricKey);
      if (!metric) continue;
      const change = Math.round((metric.average - baseline) * 100) / 100;
      results.push({ recommendationId: r.id, ...improvementMessage(metric.label, baseline, metric.average, lang) });
      planned.push({
        path: `recommendations/${r.id}`,
        data: {
          measuredValue: metric.average,
          measuredWeekId: weekId,
          measuredChange: change,
          measuredDirection: change >= TREND_DELTA ? "improving" : change <= -TREND_DELTA ? "declining" : "stable",
          measurementStatus: "measured",
          measuredNotifiedAt: completedAt,
        },
        update: true,
      });
    }

    const commitResult = await db.runTransaction(async (tx) => {
      const stateRef = db.doc(`weekly_operations/${weeklyOperationId(clubId, weekId)}`);
      const stateSnap = await tx.get(stateRef);
      if (stateSnap.data()?.analysisLockToken !== lock.token) return { committed: false, queued: [] as string[] };

      const queued: string[] = [];
      if (club.presidentId && !notify) {
        queued.push(...await queueNotificationsTx(tx, db, club.presidentId, {
          type: "report_ready", ...reportReadyMessage(lang, club.name, weekId), link: "/president/insights",
        }, { dedupeKey: `report-ready-${clubId}-${weekId}`, now: completedAt }));
        for (const m of results) {
          queued.push(...await queueNotificationsTx(tx, db, club.presidentId, {
            type: "recommendation_result", title: m.title, body: m.body, link: "/president/recommendations",
          }, { dedupeKey: `recommendation-result-${m.recommendationId}-${weekId}`, now: completedAt }));
        }
        if (recCount) {
          queued.push(...await queueNotificationsTx(tx, db, club.presidentId, {
            type: "recommendation_new", ...newRecommendationsMessage(lang, recCount), link: "/president/recommendations",
          }, { dedupeKey: `recommendations-new-${clubId}-${weekId}`, now: completedAt }));
        }
      }
      for (const write of planned) {
        if (write.update) tx.update(db.doc(write.path), write.data);
        else {
          const [collection, docId] = write.path.split("/") as [CoreCollection, string];
          if (collection in COLLECTION_SCHEMAS) {
            assertValidDoc(collection, COLLECTION_SCHEMAS[collection], docId, write.data);
          }
          tx.set(db.doc(write.path), write.data);
        }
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
        analysisCheckpoint: "completed",
        analysisCheckpointAt: completedAt,
        analysisHeartbeatAt: completedAt,
        analysisInsightCount: strengths.length + areas.length,
        analysisRecommendationCount: recCount,
        analysisVerification: verification,
        ...(analysisMeta ? { analysisAiUsage: analysisMeta } : {}),
        updatedAt: completedAt,
      }, { merge: true });
      return { committed: true, queued };
    });
    const committed = commitResult.committed;

    if (!committed) return { status: "in_progress" };

    if (commitResult.queued.length) {
      await safeProcessNotifications(db, { now: now(), ids: commitResult.queued });
    }
    if (club.presidentId && notify) {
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
    return { status: "done", insights: strengths.length + areas.length, recommendations: recCount, verification };
  } catch (error) {
    await failWeeklyOperation(db, { clubId, weekId, operation: "analysis", token: lock.token, outcome: "analysis_failed", now: now() });
    throw error;
  }
}
