import "server-only";
import { randomUUID } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { parseClampedInt } from "@/lib/ai/config";
import { adminDb } from "@/lib/firebase/admin";
import { addWeeksToWeekId, getIsoWeekId, weekIdsEndingAt } from "@/utils/dates";
import { recordCronCheckpoint } from "./domain/weekly";
import { scanAll } from "./pagination";
import { incrementCounter, logEvent } from "./observability";
import { safeProcessNotifications, type ProcessSummary } from "./notify";
import {
  closeAssessment, generateAssessmentForClub, runAnalysisForClub,
  type AnalysisResult, type GenerateResult, type PipelineDeps,
} from "./pipeline";

export interface WeeklyCronConfig {
  concurrency: number;
  /** Past weeks (including last week) closed/analysed each run. */
  catchupWeeks: number;
  /** Stop starting new club work after this budget; the next run resumes. */
  timeBudgetMs: number;
}

export function resolveWeeklyCronConfig(
  source: Record<string, string | undefined> = process.env,
): WeeklyCronConfig {
  return {
    concurrency: parseClampedInt(source.WEEKLY_CRON_CONCURRENCY, 3, 1, 10),
    catchupWeeks: parseClampedInt(source.WEEKLY_CATCHUP_WEEKS, 4, 1, 12),
    timeBudgetMs: parseClampedInt(source.WEEKLY_CRON_TIME_BUDGET_MS, 270_000, 30_000, 290_000),
  };
}

export interface CronFailure {
  clubId: string;
  weekId: string;
  stage: "close" | "analysis" | "generation" | "notifications";
  error: string;
}

export interface WeeklyCronSummary {
  runId: string;
  status: "completed" | "partial";
  startedAt: number;
  finishedAt: number;
  durationMs: number;
  currentWeekId: string;
  weeks: string[];
  clubs: { total: number; processed: number; deferred: number };
  outcomes: {
    close: Record<string, number>;
    analysis: Record<string, number>;
    generation: Record<string, number>;
  };
  failures: CronFailure[];
  notifications: ProcessSummary | null;
}

export interface WeeklyCronDeps {
  db?: Firestore;
  now?: () => number;
  config?: Partial<WeeklyCronConfig>;
  runId?: string;
  pipelineDeps?: PipelineDeps;
  listActiveClubIds?: (db: Firestore) => Promise<string[]>;
  close?: (clubId: string, weekId: string) => Promise<boolean>;
  analyze?: (clubId: string, weekId: string) => Promise<AnalysisResult>;
  generate?: (clubId: string) => Promise<GenerateResult>;
  processNotifications?: (db: Firestore) => Promise<ProcessSummary | null>;
}

const errorText = (error: unknown) =>
  (error instanceof Error ? `${error.name}: ${error.message}` : "unknown error").slice(0, 200);

/**
 * Weekly cron: per-club jobs with bounded concurrency, catch-up for missed
 * weeks, and stage isolation — a close failure skips only that week's
 * analysis, and never blocks other weeks, generation, or other clubs.
 * Progress lives in weekly_operations checkpoints plus a cron_runs record,
 * so a rerun resumes: completed weeks return their stored outcome without
 * recalling the LLM or duplicating notifications.
 */
export async function runWeeklyCron(deps: WeeklyCronDeps = {}): Promise<WeeklyCronSummary> {
  const db = deps.db ?? adminDb();
  const now = deps.now ?? Date.now;
  const config = { ...resolveWeeklyCronConfig(), ...deps.config };
  const startedAt = now();
  const currentWeekId = getIsoWeekId(new Date(startedAt));
  const weeks = weekIdsEndingAt(addWeeksToWeekId(currentWeekId, -1), config.catchupWeeks);
  const runId = deps.runId ?? `weekly-${startedAt}-${randomUUID().slice(0, 8)}`;
  const pipelineDeps: PipelineDeps = { db, now, ...deps.pipelineDeps };

  const close = deps.close ?? ((clubId, weekId) =>
    closeAssessment(clubId, weekId, { actorRole: "system", actorId: "cron", deps: pipelineDeps }));
  const analyze = deps.analyze ?? ((clubId, weekId) => runAnalysisForClub(clubId, weekId, pipelineDeps));
  const generate = deps.generate ?? ((clubId) => generateAssessmentForClub(clubId, pipelineDeps));
  const processNotifications = deps.processNotifications
    ?? ((database) => safeProcessNotifications(database, { now: now() }));

  const clubIds = deps.listActiveClubIds
    ? await deps.listActiveClubIds(db)
    : (await scanAll(db.collection("clubs").where("status", "==", "active"), [{ field: "name" }])).map((d) => d.id);

  const runRef = db.doc(`cron_runs/${runId}`);
  try {
    await runRef.set({
      type: "weekly", status: "running", startedAt, currentWeekId, weeks,
      clubCount: clubIds.length, concurrency: config.concurrency,
      catchupWeeks: config.catchupWeeks, timeBudgetMs: config.timeBudgetMs,
    });
  } catch (error) {
    console.error("cron run record failed", { runId, error });
  }

  const outcomes: WeeklyCronSummary["outcomes"] = { close: {}, analysis: {}, generation: {} };
  const failures: CronFailure[] = [];
  const count = (stage: keyof typeof outcomes, outcome: string) => {
    outcomes[stage][outcome] = (outcomes[stage][outcome] ?? 0) + 1;
  };
  const checkpoint = async (clubId: string, weekId: string, stage: string, outcome: string) => {
    try {
      await recordCronCheckpoint(db, { clubId, weekId, runId, stage, outcome, now: now() });
    } catch (error) {
      console.error("cron checkpoint failed", { runId, clubId, weekId, stage, error });
    }
  };
  const overBudget = () => now() - startedAt > config.timeBudgetMs;

  let processed = 0;
  let deferred = 0;
  let deferredWork = false;
  const queue = [...clubIds];
  const workers = Array.from({ length: Math.min(config.concurrency, queue.length) }, async () => {
    for (;;) {
      const clubId = queue.shift();
      if (!clubId) return;
      if (overBudget()) {
        deferred++;
        continue;
      }
      processed++;
      for (const weekId of weeks) {
        if (overBudget()) {
          deferredWork = true;
          count("close", "deferred");
          await checkpoint(clubId, weekId, "close", "deferred");
          break;
        }
        let closed: boolean;
        try {
          closed = await close(clubId, weekId);
          count("close", closed ? "closed" : "no_assessment");
          await checkpoint(clubId, weekId, "close", closed ? "closed" : "no_assessment");
        } catch (error) {
          // Close failure isolates to this week; generation still runs below.
          count("close", "failed");
          failures.push({ clubId, weekId, stage: "close", error: errorText(error) });
          await checkpoint(clubId, weekId, "close", "failed");
          continue;
        }
        try {
          const result = await analyze(clubId, weekId);
          count("analysis", result.status);
          if (result.status === "ai_failed") {
            failures.push({ clubId, weekId, stage: "analysis", error: result.message });
          }
          await checkpoint(clubId, weekId, "analysis", result.status);
        } catch (error) {
          count("analysis", "failed");
          failures.push({ clubId, weekId, stage: "analysis", error: errorText(error) });
          await checkpoint(clubId, weekId, "analysis", "failed");
        }
      }
      if (overBudget()) {
        deferredWork = true;
        count("generation", "deferred");
        await checkpoint(clubId, currentWeekId, "generation", "deferred");
        continue;
      }
      try {
        const result = await generate(clubId);
        count("generation", result.status);
        await checkpoint(clubId, currentWeekId, "generation", result.status);
      } catch (error) {
        count("generation", "failed");
        failures.push({ clubId, weekId: currentWeekId, stage: "generation", error: errorText(error) });
        await checkpoint(clubId, currentWeekId, "generation", "failed");
      }
    }
  });
  await Promise.all(workers);

  let notifications: ProcessSummary | null = null;
  try {
    notifications = await processNotifications(db);
  } catch (error) {
    failures.push({ clubId: "-", weekId: currentWeekId, stage: "notifications", error: errorText(error) });
  }

  const finishedAt = now();
  const summary: WeeklyCronSummary = {
    runId,
    status: failures.length || deferred || deferredWork ? "partial" : "completed",
    startedAt,
    finishedAt,
    durationMs: Math.max(0, finishedAt - startedAt),
    currentWeekId,
    weeks,
    clubs: { total: clubIds.length, processed, deferred },
    outcomes,
    failures: failures.slice(0, 50),
    notifications,
  };
  try {
    await runRef.set({ ...summary, type: "weekly" }, { merge: true });
  } catch (error) {
    console.error("cron run record update failed", { runId, error });
  }
  incrementCounter("cron_weekly_runs");
  if (summary.status === "partial") incrementCounter("cron_weekly_partial");
  incrementCounter("cron_weekly_failures", failures.length);
  logEvent("weekly_cron", {
    runId, status: summary.status, durationMs: summary.durationMs,
    clubsTotal: summary.clubs.total, clubsDeferred: summary.clubs.deferred,
    failureCount: failures.length,
  });
  return summary;
}
