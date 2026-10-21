import "server-only";
import type {
  Assessment, AssessmentResponse, Club, ClubActivity, ClubEvent, Recommendation, WeeklyAnalytics,
} from "@/types";
import { adminDb } from "@/lib/firebase/admin";
import { env } from "@/lib/env";
import { generateStructured } from "@/lib/ai/client";
import { parseAiLanguage, withLanguage } from "@/lib/ai/language";
import { analysisSchema, generatedAssessmentSchema, validateAnalysisAgainstMetrics } from "@/lib/ai/schemas";
import { ANALYSIS_SYSTEM, buildAnalysisPrompt } from "@/lib/ai/prompts/analysis";
import { ASSESSMENT_SYSTEM, buildAssessmentPrompt } from "@/lib/ai/prompts/assessment";
import { prepareComments } from "@/lib/ai/sanitize";
import { isAreaSupported, isStrengthSupported } from "@/lib/ai/verify";
import { computeWeeklyAnalytics } from "@/lib/analytics";
import { getIsoWeekId } from "@/utils/dates";
import { assessmentNewMessage, newRecommendationsMessage, reportReadyMessage } from "@/utils/notifyMessages";
import { improvementMessage } from "@/utils/recommendations";
import { notify } from "./notify";

const db = () => adminDb();
type Doc<T> = T & { id: string };

async function listWhere<T>(collection: string, field: string, value: string): Promise<Doc<T>[]> {
  const snap = await db().collection(collection).where(field, "==", value).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Doc<T>);
}

export async function approvedMemberIds(clubId: string): Promise<string[]> {
  const snap = await db().collection("club_memberships").where("clubId", "==", clubId).where("status", "==", "approved").get();
  return snap.docs.map((d) => d.data().userId as string);
}

/* ------------------------------------------------------------------ */
/* Assessment generation                                              */
/* ------------------------------------------------------------------ */
export type GenerateResult =
  | { status: "created" | "exists"; id: string }
  | { status: "skipped"; reason: string };

export async function generateAssessmentForClub(clubId: string): Promise<GenerateResult> {
  const clubSnap = await db().doc(`clubs/${clubId}`).get();
  if (!clubSnap.exists) return { status: "skipped", reason: "club not found" };
  const club = { id: clubSnap.id, ...clubSnap.data() } as Club;
  if (club.status !== "active") return { status: "skipped", reason: "club inactive" };
  const lang = parseAiLanguage(club.language);

  const weekId = getIsoWeekId();
  const existing = await db().collection("assessments").where("clubId", "==", clubId).where("weekId", "==", weekId).limit(1).get();
  if (!existing.empty) return { status: "exists", id: existing.docs[0]!.id }; // never duplicate a week

  const members = await approvedMemberIds(clubId);
  if (members.length === 0) return { status: "skipped", reason: "no approved members" };

  const [activities, events, assessments, recs, analytics, category] = await Promise.all([
    listWhere<ClubActivity>("activities", "clubId", clubId),
    listWhere<ClubEvent>("events", "clubId", clubId),
    listWhere<Assessment>("assessments", "clubId", clubId),
    listWhere<Recommendation>("recommendations", "clubId", clubId),
    listWhere<WeeklyAnalytics>("analytics", "clubId", clubId),
    db().doc(`categories/${club.categoryId}`).get(),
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

  const out = await generateStructured({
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

  const ref = db().collection("assessments").doc();
  await ref.set({
    clubId,
    weekId,
    status: "open",
    createdAt: Date.now(),
    questions: out.questions.map((q, i) => ({ ...q, id: `q${i + 1}` })),
  });
  await notify(members, {
    type: "assessment_new",
    ...assessmentNewMessage(lang, club.name),
    link: "/assessment",
  });
  return { status: "created", id: ref.id };
}

export async function closeAssessment(clubId: string, weekId: string) {
  const snap = await db().collection("assessments").where("clubId", "==", clubId).where("weekId", "==", weekId).limit(1).get();
  if (snap.empty) return false;
  await snap.docs[0]!.ref.update({ status: "closed" });
  return true;
}

/* ------------------------------------------------------------------ */
/* Analytics + AI analysis                                            */
/* ------------------------------------------------------------------ */
export type AnalysisResult =
  | { status: "no_assessment" | "already_analyzed" }
  | { status: "below_threshold"; responseCount: number; required: number }
  | { status: "ai_failed"; message: string }
  | { status: "done"; insights: number; recommendations: number };

export async function runAnalysisForClub(clubId: string, weekId: string): Promise<AnalysisResult> {
  const aSnap = await db().collection("assessments").where("clubId", "==", clubId).where("weekId", "==", weekId).limit(1).get();
  if (aSnap.empty) return { status: "no_assessment" };
  const assessment = { id: aSnap.docs[0]!.id, ...aSnap.docs[0]!.data() } as Assessment;

  // Late responses are impossible once closed, so a week analysed with insights is final.
  const existingInsights = await db().collection("insights").where("clubId", "==", clubId).where("weekId", "==", weekId).limit(1).get();
  if (!existingInsights.empty) return { status: "already_analyzed" };

  const clubSnap = await db().doc(`clubs/${clubId}`).get();
  const club = { id: clubSnap.id, ...clubSnap.data() } as Club;
  const lang = parseAiLanguage(club.language);
  const categorySnap = await db().doc(`categories/${club.categoryId}`).get();
  const categoryName = (categorySnap.data()?.name as string | undefined) ?? "General";

  const [respSnap, members, history] = await Promise.all([
    db().collection("assessment_responses").where("assessmentId", "==", assessment.id).get(),
    approvedMemberIds(clubId),
    listWhere<WeeklyAnalytics>("analytics", "clubId", clubId),
  ]);
  const responses = respSnap.docs.map((d) => d.data() as AssessmentResponse);
  const past = history.filter((h) => h.weekId < weekId).sort((a, b) => a.weekId.localeCompare(b.weekId));

  const computed = computeWeeklyAnalytics({
    clubId, weekId, questions: assessment.questions, responses,
    eligibleMembers: members.length, previous: past.at(-1) ?? null, minResponses: env.minResponses,
  });
  const analyticsRef = db().doc(`analytics/${clubId}_${weekId}`);
  await analyticsRef.set({ ...computed, report: null });

  if (computed.belowThreshold)
    return { status: "below_threshold", responseCount: computed.responseCount, required: env.minResponses };

  // ---- qualitative input: anonymous, PII-stripped, shuffled ----
  const textIds = assessment.questions.filter((q) => q.type === "short_answer").map((q) => q.id);
  const rawComments = responses.flatMap((r) => textIds.map((id) => r.answers[id]).filter((v): v is string => typeof v === "string"));
  const userDocs = responses.length ? await db().getAll(...responses.map((r) => db().doc(`users/${r.userId}`))) : [];
  const names = userDocs.map((u) => String(u.data()?.name ?? "")).filter(Boolean);
  const comments = prepareComments(rawComments, names);

  const allRecs = await listWhere<Recommendation>("recommendations", "clubId", clubId);
  const openRecs = allRecs.filter((r) => r.status === "not_started" || r.status === "in_progress");

  let out;
  try {
    out = await generateStructured({
      system: withLanguage(ANALYSIS_SYSTEM, lang),
      schema: analysisSchema,
      // Arabic text uses noticeably more tokens; too small a limit would cut the JSON off.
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
  } catch (e) {
    console.error("AI analysis failed", e);
    return { status: "ai_failed", message: "Metrics were saved, but the AI analysis could not be completed. Try again later." };
  }

  // ---- drop any finding the numbers do not support ----
  const hasThemes = out.feedback_themes.length > 0;
  const strengths = out.strengths.filter((s) => isStrengthSupported(s, computed.metrics, computed.trends));
  const areas = out.areas_for_improvement
    .map((a, index) => ({ a, index }))
    .filter(({ a }) => isAreaSupported(a, computed.metrics, computed.trends, hasThemes));

  const avgOf = (k: string) => computed.metrics.find((m) => m.metricKey === k)?.average;
  const batch = db().batch();
  const now = Date.now();
  const mkInsight = (kind: "strength" | "area_for_improvement", f: (typeof strengths)[number]) => {
    const ref = db().collection("insights").doc();
    batch.set(ref, {
      clubId, weekId, kind, title: f.title, description: f.description,
      supportingMetrics: f.metricKeys.flatMap((k) => (avgOf(k) === undefined ? [] : [{ metricKey: k, value: avgOf(k)! }])),
      evidenceType: f.evidenceType ?? null, createdAt: now,
    });
    return ref.id;
  };
  strengths.forEach((s) => mkInsight("strength", s));
  const areaInsightId = new Map<number, { id: string; metricKey?: string }>();
  for (const { a, index } of areas) areaInsightId.set(index, { id: mkInsight("area_for_improvement", a), metricKey: a.metricKeys[0] });

  let recCount = 0;
  const openKeys = new Set(openRecs.map((r) => r.metricKey).filter(Boolean));
  for (const r of out.recommendations) {
    const target = areaInsightId.get(r.improvementIndex);
    if (!target) continue;
    if (target.metricKey && openKeys.has(target.metricKey)) continue; // already being worked on
    const ref = db().collection("recommendations").doc();
    batch.set(ref, {
      clubId, insightId: target.id, metricKey: target.metricKey ?? null,
      problem: r.problem, evidence: r.evidence, recommendation: r.recommendation, expectedGoal: r.expectedGoal,
      status: "not_started", baselineValue: target.metricKey ? avgOf(target.metricKey) ?? null : null,
      createdAt: now, updatedAt: now,
    });
    recCount++;
  }

  // ---- tell the president how a completed recommendation's metric moved (once per recommendation) ----
  const results: { title: string; body: string }[] = [];
  for (const r of allRecs) {
    if (r.status !== "completed" || r.measuredNotifiedAt || !r.metricKey || r.valueAtCompletion === undefined || !r.completedWeekId) continue;
    if (r.completedWeekId >= weekId) continue;
    const metric = computed.metrics.find((m) => m.metricKey === r.metricKey);
    if (!metric) continue;
    results.push(improvementMessage(metric.label, r.valueAtCompletion, metric.average, lang));
    batch.update(db().doc(`recommendations/${r.id}`), { measuredNotifiedAt: now });
  }

  batch.update(analyticsRef, { report: { executiveSummary: out.executive_summary, themes: out.feedback_themes } });
  await batch.commit();

  if (club.presidentId) {
    await notify(club.presidentId, { type: "report_ready", ...reportReadyMessage(lang, club.name, weekId), link: "/president/insights" });
    for (const m of results) await notify(club.presidentId, { type: "recommendation_result", title: m.title, body: m.body, link: "/president/recommendations" });
    if (recCount) await notify(club.presidentId, { type: "recommendation_new", ...newRecommendationsMessage(lang, recCount), link: "/president/recommendations" });
  }
  return { status: "done", insights: strengths.length + areas.length, recommendations: recCount };
}