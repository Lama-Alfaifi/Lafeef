import { describe, expect, it, vi } from "vitest";
import { assertCronAuthorized } from "@/lib/server/cronAuth";
import { resolveWeeklyCronConfig, runWeeklyCron } from "@/lib/server/cronWeekly";
import {
  acquireWeeklyOperation, failWeeklyOperation, heartbeatWeeklyOperation, withLockHeartbeat,
} from "@/lib/server/domain/weekly";
import { addWeeksToWeekId, weekIdsEndingAt } from "@/utils/dates";
import { FakeFirestore, asFirestore } from "./helpers/fakeFirestore";

const NOW = Date.UTC(2026, 9, 5, 12); // Monday of 2026-W41

describe("week arithmetic", () => {
  it("shifts across year boundaries and builds catch-up windows", () => {
    expect(addWeeksToWeekId("2026-W41", -1)).toBe("2026-W40");
    expect(addWeeksToWeekId("2027-W01", -1)).toBe("2026-W53");
    expect(addWeeksToWeekId("2026-W53", 1)).toBe("2027-W01");
    expect(weekIdsEndingAt("2026-W40", 4)).toEqual(["2026-W37", "2026-W38", "2026-W39", "2026-W40"]);
    expect(weekIdsEndingAt("2026-W40", 1)).toEqual(["2026-W40"]);
  });
  it("cron config defaults and clamps", () => {
    expect(resolveWeeklyCronConfig({})).toEqual({ concurrency: 3, catchupWeeks: 4, timeBudgetMs: 270_000 });
    expect(resolveWeeklyCronConfig({ WEEKLY_CRON_CONCURRENCY: "99", WEEKLY_CATCHUP_WEEKS: "0" }))
      .toMatchObject({ concurrency: 10, catchupWeeks: 1 });
  });
});

describe("cron authorization", () => {
  const req = (auth?: string) => new Request("https://example.test/api/cron/weekly", {
    headers: auth ? { authorization: auth } : {},
  });
  it("requires a long secret and compares in constant time", () => {
    const secret = "s".repeat(40);
    expect(() => assertCronAuthorized(req(`Bearer ${secret}`), secret)).not.toThrow();
    expect(() => assertCronAuthorized(req("Bearer wrong"), secret)).toThrow(/Unauthorized/);
    expect(() => assertCronAuthorized(req(), secret)).toThrow(/Unauthorized/);
    expect(() => assertCronAuthorized(req("Bearer short"), "short")).toThrow(/not configured/);
    expect(() => assertCronAuthorized(req(), "")).toThrow(/not configured/);
    // Passing undefined falls back to the environment, so stub it explicitly.
    vi.stubEnv("CRON_SECRET", "");
    try {
      expect(() => assertCronAuthorized(req())).toThrow(/not configured/);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("weekly lock heartbeat and cooldown", () => {
  it("heartbeat extends only the owner's lock and records checkpoints", async () => {
    const fake = new FakeFirestore();
    const db = asFirestore(fake);
    const lock = await acquireWeeklyOperation(db, {
      clubId: "c1", weekId: "2026-W40", operation: "analysis", now: NOW, lockTtlMs: 60_000,
    });
    if (!lock.acquired) throw new Error("lock not acquired");
    expect(fake.raw("weekly_operations/c1_2026-W40")).toMatchObject({
      analysisCheckpoint: "acquired", analysisLockExpiresAt: NOW + 60_000,
    });
    await expect(heartbeatWeeklyOperation(db, {
      clubId: "c1", weekId: "2026-W40", operation: "analysis", token: "other", now: NOW + 50_000,
    })).resolves.toBe(false);
    await expect(heartbeatWeeklyOperation(db, {
      clubId: "c1", weekId: "2026-W40", operation: "analysis", token: lock.token,
      now: NOW + 50_000, checkpoint: "ai_running",
    })).resolves.toBe(true);
    expect(fake.raw("weekly_operations/c1_2026-W40")).toMatchObject({
      analysisLockExpiresAt: NOW + 110_000, analysisCheckpoint: "ai_running", analysisHeartbeatAt: NOW + 50_000,
    });
  });

  it("withLockHeartbeat keeps the lock alive during long work", async () => {
    vi.useFakeTimers();
    try {
      const fake = new FakeFirestore();
      const db = asFirestore(fake);
      const lock = await acquireWeeklyOperation(db, {
        clubId: "c1", weekId: "2026-W40", operation: "generation", now: NOW, lockTtlMs: 90_000,
      });
      if (!lock.acquired) throw new Error("lock not acquired");
      let clock = NOW;
      const work = withLockHeartbeat(db,
        { clubId: "c1", weekId: "2026-W40", operation: "generation", token: lock.token, lockTtlMs: 90_000 },
        async () => {
          clock += 180_000; // longer than the original TTL
          await new Promise((resolve) => setTimeout(resolve, 180_000));
          return "done";
        },
        { intervalMs: 60_000, now: () => clock });
      await vi.advanceTimersByTimeAsync(180_000);
      await expect(work).resolves.toBe("done");
      const state = fake.raw("weekly_operations/c1_2026-W40")!;
      expect(Number(state.generationLockExpiresAt)).toBeGreaterThan(NOW + 180_000);
      expect(state.generationCheckpoint).toBe("ai_running");
    } finally {
      vi.useRealTimers();
    }
  });

  it("failed operations back off exponentially", async () => {
    const fake = new FakeFirestore();
    const db = asFirestore(fake);
    let now = NOW;
    for (const expectedCooldown of [60_000, 120_000, 240_000]) {
      const lock = await acquireWeeklyOperation(db, {
        clubId: "c1", weekId: "2026-W40", operation: "analysis", now,
      });
      if (!lock.acquired) throw new Error("lock not acquired");
      await failWeeklyOperation(db, {
        clubId: "c1", weekId: "2026-W40", operation: "analysis", token: lock.token,
        outcome: "ai_failed", now,
      });
      expect(fake.raw("weekly_operations/c1_2026-W40")?.analysisCooldownUntil).toBe(now + expectedCooldown);
      now += expectedCooldown + 1;
    }
  });
});

describe("weekly cron runner", () => {
  const baseDeps = (fake: FakeFirestore) => ({
    db: asFirestore(fake),
    now: () => NOW,
    config: { concurrency: 2, catchupWeeks: 2, timeBudgetMs: 270_000 },
    listActiveClubIds: async () => ["club-a", "club-b"],
    processNotifications: async () => ({ claimed: 0, delivered: 0, retried: 0, dead: 0, skipped: 0, cleaned: 0 }),
  });

  it("catches up missed weeks oldest-first, then generates the current week", async () => {
    const fake = new FakeFirestore();
    const calls: string[] = [];
    const summary = await runWeeklyCron({
      ...baseDeps(fake),
      runId: "run-1",
      close: async (clubId, weekId) => { calls.push(`close:${clubId}:${weekId}`); return true; },
      analyze: async (clubId, weekId) => { calls.push(`analyze:${clubId}:${weekId}`); return { status: "done", insights: 1, recommendations: 0 }; },
      generate: async (clubId) => { calls.push(`generate:${clubId}`); return { status: "created", id: `${clubId}_2026-W41` }; },
    });
    expect(summary.weeks).toEqual(["2026-W39", "2026-W40"]);
    expect(summary.currentWeekId).toBe("2026-W41");
    expect(summary.status).toBe("completed");
    expect(summary.outcomes).toEqual({
      close: { closed: 4 }, analysis: { done: 4 }, generation: { created: 2 },
    });
    for (const club of ["club-a", "club-b"]) {
      const clubCalls = calls.filter((c) => c.includes(club));
      expect(clubCalls).toEqual([
        `close:${club}:2026-W39`, `analyze:${club}:2026-W39`,
        `close:${club}:2026-W40`, `analyze:${club}:2026-W40`,
        `generate:${club}`,
      ]);
    }
    expect(fake.raw("cron_runs/run-1")).toMatchObject({ status: "completed", clubCount: 2 });
    expect(fake.raw("weekly_operations/club-a_2026-W40")).toMatchObject({
      lastCronRunId: "run-1", lastCronStage: "analysis", lastCronOutcome: "done",
    });
  });

  it("isolates close/analysis/generation failures per club and week", async () => {
    const fake = new FakeFirestore();
    const generated: string[] = [];
    const summary = await runWeeklyCron({
      ...baseDeps(fake),
      close: async (clubId, weekId) => {
        if (clubId === "club-a" && weekId === "2026-W39") throw new Error("close boom");
        return true;
      },
      analyze: async (clubId, weekId) => {
        if (clubId === "club-b") throw new Error("analysis boom");
        return { status: "done", insights: 0, recommendations: 0 };
      },
      generate: async (clubId) => { generated.push(clubId); return { status: "created", id: "x" }; },
    });
    expect(summary.status).toBe("partial");
    // Close failure skipped only that week's analysis; generation still ran for both.
    expect(summary.outcomes.analysis).toEqual({ done: 1, failed: 2 });
    expect(generated.sort()).toEqual(["club-a", "club-b"]);
    expect(summary.failures.map((f) => f.stage).sort()).toEqual(["analysis", "analysis", "close"]);
  });

  it("limits concurrency across clubs", async () => {
    const fake = new FakeFirestore();
    let active = 0;
    let maxActive = 0;
    const clubs = ["c1", "c2", "c3", "c4", "c5", "c6"];
    await runWeeklyCron({
      ...baseDeps(fake),
      config: { concurrency: 2, catchupWeeks: 1, timeBudgetMs: 270_000 },
      listActiveClubIds: async () => clubs,
      close: async () => true,
      analyze: async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 10));
        active--;
        return { status: "done", insights: 0, recommendations: 0 };
      },
      generate: async () => ({ status: "exists", id: "x" }),
    });
    expect(maxActive).toBe(2);
  });

  it("defers remaining clubs past the time budget for the next run", async () => {
    const fake = new FakeFirestore();
    let clock = NOW;
    const summary = await runWeeklyCron({
      ...baseDeps(fake),
      now: () => clock,
      config: { concurrency: 1, catchupWeeks: 1, timeBudgetMs: 1_000 },
      listActiveClubIds: async () => ["c1", "c2", "c3"],
      close: async () => { clock += 2_000; return true; },
      analyze: async () => ({ status: "done", insights: 0, recommendations: 0 }),
      generate: async () => ({ status: "created", id: "x" }),
    });
    expect(summary.clubs).toEqual({ total: 3, processed: 1, deferred: 2 });
    expect(summary.status).toBe("partial");
  });

  it("resume: a rerun completes failed work without repeating finished stages", async () => {
    const fake = new FakeFirestore();
    const state = { analysisDone: false, generated: false };
    const deps = {
      ...baseDeps(fake),
      config: { concurrency: 1, catchupWeeks: 1, timeBudgetMs: 270_000 },
      listActiveClubIds: async () => ["club-a"],
      close: async () => true,
      analyze: async () => {
        if (!state.analysisDone) {
          state.analysisDone = true;
          return { status: "ai_failed", message: "try later" } as const;
        }
        return { status: "done", insights: 1, recommendations: 0 } as const;
      },
      generate: async () => {
        if (state.generated) return { status: "exists", id: "club-a_2026-W41" } as const;
        state.generated = true;
        return { status: "created", id: "club-a_2026-W41" } as const;
      },
    };
    const first = await runWeeklyCron({ ...deps, runId: "run-a" });
    expect(first.outcomes).toMatchObject({ analysis: { ai_failed: 1 }, generation: { created: 1 } });
    const second = await runWeeklyCron({ ...deps, runId: "run-b" });
    expect(second.outcomes).toMatchObject({ analysis: { done: 1 }, generation: { exists: 1 } });
    expect(second.status).toBe("completed");
  });
});

describe("weekly cron with the real pipeline", () => {
  const questions = [
    { id: "q1", type: "rating", text: "Overall satisfaction?", metricKey: "overall_satisfaction", required: true },
    { id: "q2", type: "short_answer", text: "Anything else?", required: false },
  ];
  function seed(fake: FakeFirestore) {
    fake.seed("clubs/club1", {
      name: "Robotics", categoryId: "cat1", description: "Robots", mission: "Build", goals: [],
      contact: {}, socialLinks: [], status: "active", presidentId: "pres1", createdAt: 0, updatedAt: 0, language: "en",
    });
    fake.seed("categories/cat1", { name: "Tech", createdAt: 0 });
    for (let i = 1; i <= 6; i++) {
      fake.seed(`users/u${i}`, { uid: `u${i}`, name: `Student ${i}`, email: `u${i}@example.edu`, interests: [], role: "student", createdAt: 0 });
      fake.seed(`club_memberships/club1_u${i}`, { clubId: "club1", userId: `u${i}`, role: "member", status: "approved", requestedAt: 0 });
    }
    for (const weekId of ["2026-W39", "2026-W40"]) {
      fake.seed(`assessments/club1_${weekId}`, { clubId: "club1", weekId, status: "open", createdAt: 0, questions });
      for (let i = 1; i <= 6; i++) {
        fake.seed(`assessment_responses/club1_${weekId}_u${i}`, {
          assessmentId: `club1_${weekId}`, clubId: "club1", userId: `u${i}`,
          answers: { q1: 5, q2: "great session" }, submittedAt: 0,
        });
      }
    }
    return fake;
  }
  const reason = "New club topic with no earlier metric.";
  const generated = {
    questions: [
      { type: "rating", text: "How satisfied are you with the club this week?", metricKey: "overall_satisfaction", newMetricReason: reason, required: true },
      { type: "rating", text: "Hands on activities?", metricKey: "hands_on", newMetricReason: reason, required: true },
      { type: "rating", text: "Communication quality?", metricKey: "communication", newMetricReason: reason, required: true },
      { type: "rating", text: "Meeting organization?", metricKey: "organization", newMetricReason: reason, required: true },
      { type: "multiple_choice", text: "Which format helped most?", metricKey: "preferred_format", newMetricReason: reason, options: ["Workshop", "Lecture"], required: true },
      { type: "short_answer", text: "What else should we know?", required: false },
    ],
  };
  const analysis = {
    executive_summary: "Members are broadly satisfied this week.",
    strengths: [{ title: "Satisfaction is high", description: "Overall satisfaction is strong.", metricKeys: ["overall_satisfaction"] }],
    areas_for_improvement: [],
    feedback_themes: [],
    recommendations: [],
  };

  it("catches up two weeks, generates, and a rerun recalls no AI and duplicates nothing", async () => {
    const fake = seed(new FakeFirestore());
    let generationCalls = 0;
    let analysisCalls = 0;
    const generateStructured = vi.fn(async (opts: { schema: unknown }) => {
      // Distinguish by prompt shape: analysis prompts carry trusted metrics.
      const prompt = (opts as { prompt?: string }).prompt ?? "";
      if (prompt.includes("Trusted computed data")) { analysisCalls++; return analysis; }
      generationCalls++;
      return generated;
    }) as never;
    const deps = {
      db: asFirestore(fake), now: () => NOW,
      config: { concurrency: 1, catchupWeeks: 2, timeBudgetMs: 270_000 },
      pipelineDeps: { minResponses: 5, generateStructured },
    };
    const first = await runWeeklyCron({ ...deps, runId: "int-1" });
    expect(first.status).toBe("completed");
    expect(first.outcomes).toEqual({
      close: { closed: 2 }, analysis: { done: 2 }, generation: { created: 1 },
    });
    expect(analysisCalls).toBe(2);
    expect(generationCalls).toBe(1);
    expect(fake.all("insights")).toHaveLength(2);
    expect(fake.raw("assessments/club1_2026-W39")?.status).toBe("closed");
    expect(fake.raw("weekly_operations/club1_2026-W40")).toMatchObject({
      closeStatus: "completed", analysisStatus: "completed", analysisCheckpoint: "completed",
    });
    const notificationsAfterFirst = fake.all("notifications").length;
    expect(notificationsAfterFirst).toBeGreaterThan(0);

    const second = await runWeeklyCron({ ...deps, runId: "int-2" });
    expect(second.outcomes).toEqual({
      close: { closed: 2 }, analysis: { already_analyzed: 2 }, generation: { exists: 1 },
    });
    expect(analysisCalls).toBe(2);
    expect(generationCalls).toBe(1);
    expect(fake.all("insights")).toHaveLength(2);
    expect(fake.all("notifications")).toHaveLength(notificationsAfterFirst);
  });

  it("generation refuses to write after losing the weekly lock", async () => {
    const fake = seed(new FakeFirestore());
    const { generateAssessmentForClub } = await import("@/lib/server/pipeline");
    const generateStructured = vi.fn(async () => {
      // Simulate another runner taking over while the LLM call was in flight.
      const state = fake.raw("weekly_operations/club1_2026-W41") ?? {};
      fake.seed("weekly_operations/club1_2026-W41", { ...state, generationLockToken: "someone-else" });
      return generated;
    }) as never;
    const result = await generateAssessmentForClub("club1", {
      db: asFirestore(fake), now: () => NOW, generateStructured,
    });
    expect(result.status).toBe("in_progress");
    expect(fake.raw("assessments/club1_2026-W41")).toBeUndefined();
    expect(fake.all("notifications").filter((n) => n.data.type === "assessment_new")).toEqual([]);
  });
});
