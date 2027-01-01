import { describe, expect, it, vi } from "vitest";
import {
  enqueueNotifications, notificationDocId, processNotificationOutbox, processOutboxEntries,
  queueNotificationsTx, resolveNotificationConfig,
} from "@/lib/server/domain/notificationOutbox";
import { notify, safeNotify } from "@/lib/server/notify";
import { FakeFirestore, asFirestore } from "./helpers/fakeFirestore";

const NOW = 1_700_000_000_000;
const input = { type: "report_ready", title: "Report ready", body: "Your report is ready.", link: "/president/insights" };
const config = { maxAttempts: 3, retryBaseMs: 60_000, retryMaxMs: 3_600_000, batchSize: 100, retentionDays: 30 };

describe("notification outbox", () => {
  it("config defaults and clamps", () => {
    expect(resolveNotificationConfig({})).toMatchObject({ maxAttempts: 5, batchSize: 100, retentionDays: 30 });
    expect(resolveNotificationConfig({ NOTIFICATION_MAX_ATTEMPTS: "99", NOTIFICATION_BATCH_SIZE: "0" }))
      .toMatchObject({ maxAttempts: 10, batchSize: 1 });
  });

  it("dedupes by key+recipient and delivers exactly one notification", async () => {
    const fake = new FakeFirestore();
    const db = asFirestore(fake);
    const first = await enqueueNotifications(db, ["u1", "u2", "u1"], input, { dedupeKey: "report-1", now: NOW });
    const second = await enqueueNotifications(db, ["u1", "u2"], input, { dedupeKey: "report-1", now: NOW + 1000 });
    expect(first).toEqual(second);
    expect(fake.all("notification_outbox")).toHaveLength(2);

    const summary = await processNotificationOutbox(db, { now: NOW, config });
    expect(summary).toMatchObject({ delivered: 2, retried: 0, dead: 0 });
    expect(fake.all("notifications")).toHaveLength(2);
    // Reprocessing and re-enqueueing after delivery create nothing new.
    await processNotificationOutbox(db, { now: NOW + 60_000, config });
    await enqueueNotifications(db, ["u1"], input, { dedupeKey: "report-1", now: NOW + 120_000 });
    await processNotificationOutbox(db, { now: NOW + 180_000, config });
    expect(fake.all("notifications")).toHaveLength(2);
    expect(fake.raw(`notification_outbox/${notificationDocId("report-1", "u1")}`)).toMatchObject({ status: "delivered", attempts: 1 });
  });

  it("queues inside a core transaction and rolls back with it", async () => {
    const fake = new FakeFirestore();
    const db = asFirestore(fake);
    await expect(fake.runTransaction(async (tx) => {
      await queueNotificationsTx(tx as never, db, "u1", input, { dedupeKey: "tx-1", now: NOW });
      tx.set(fake.doc("clubs/c1"), { name: "Chess" });
      throw new Error("core failed");
    })).rejects.toThrow("core failed");
    expect(fake.all("notification_outbox")).toEqual([]);
    expect(fake.all("clubs")).toEqual([]);
  });

  it("retries with backoff, then dead-letters after max attempts", async () => {
    const fake = new FakeFirestore();
    const db = asFirestore(fake);
    const [id] = await enqueueNotifications(db, "u1", input, { dedupeKey: "retry-1", now: NOW, maxAttempts: 3 });
    const deliver = vi.fn(async () => { throw Object.assign(new Error("boom"), { code: "unavailable" }); });

    let summary = await processOutboxEntries(db, [id!], { now: NOW, config, deliver, random: () => 0.5 });
    expect(summary).toMatchObject({ claimed: 1, retried: 1, dead: 0 });
    expect(fake.raw(`notification_outbox/${id}`)).toMatchObject({
      status: "pending", attempts: 1, nextAttemptAt: NOW + 30_000, lastErrorCode: "unavailable",
    });
    // Not due yet: processor skips it.
    summary = await processNotificationOutbox(db, { now: NOW + 1_000, config, deliver, random: () => 0.5 });
    expect(summary.claimed).toBe(0);

    summary = await processNotificationOutbox(db, { now: NOW + 30_000, config, deliver, random: () => 0.5 });
    expect(summary.retried).toBe(1);
    expect(fake.raw(`notification_outbox/${id}`)).toMatchObject({ attempts: 2, nextAttemptAt: NOW + 30_000 + 60_000 });

    summary = await processNotificationOutbox(db, { now: NOW + 90_000, config, deliver, random: () => 0.5 });
    expect(summary.dead).toBe(1);
    expect(fake.raw(`notification_outbox/${id}`)).toMatchObject({ status: "dead", attempts: 3 });
    expect(fake.all("notifications")).toEqual([]);
    // Dead entries are never resurrected by re-enqueue with the same key.
    await enqueueNotifications(db, "u1", input, { dedupeKey: "retry-1", now: NOW + 200_000, maxAttempts: 3 });
    expect(fake.raw(`notification_outbox/${id}`)).toMatchObject({ status: "dead" });
  });

  it("reclaims an expired processing lock and isolates per-entry failures", async () => {
    const fake = new FakeFirestore();
    const db = asFirestore(fake);
    await enqueueNotifications(db, ["u1", "u2"], input, { dedupeKey: "batch-1", now: NOW });
    const stuckId = notificationDocId("batch-1", "u1");
    fake.seed(`notification_outbox/${stuckId}`, {
      ...fake.raw(`notification_outbox/${stuckId}`),
      status: "processing", attempts: 1, lockToken: "old-token", lockExpiresAt: NOW - 1,
    });
    const summary = await processNotificationOutbox(db, {
      now: NOW, config,
      deliver: async (entry) => { if (entry.userId === "u2") throw new Error("nope"); },
      random: () => 0,
    });
    expect(summary).toMatchObject({ delivered: 1, retried: 1 });
    expect(fake.raw(`notification_outbox/${stuckId}`)).toMatchObject({ status: "delivered", attempts: 2 });
  });

  it("concurrent processors deliver once", async () => {
    const fake = new FakeFirestore();
    const db = asFirestore(fake);
    await enqueueNotifications(db, ["u1", "u2", "u3"], input, { dedupeKey: "race-1", now: NOW });
    const [a, b] = await Promise.all([
      processNotificationOutbox(db, { now: NOW, config }),
      processNotificationOutbox(db, { now: NOW, config }),
    ]);
    expect(a.delivered + b.delivered).toBe(3);
    expect(fake.all("notifications")).toHaveLength(3);
  });

  it("cleans delivered entries past retention but keeps dead letters", async () => {
    const fake = new FakeFirestore();
    const db = asFirestore(fake);
    fake.seed("notification_outbox/old-delivered", {
      userId: "u1", dedupeKey: "old", ...input, status: "delivered", attempts: 1, maxAttempts: 3,
      nextAttemptAt: 0, createdAt: 0, updatedAt: 0, deliveredAt: NOW - 31 * 86_400_000,
    });
    fake.seed("notification_outbox/old-dead", {
      userId: "u1", dedupeKey: "dead", ...input, status: "dead", attempts: 3, maxAttempts: 3,
      nextAttemptAt: 0, createdAt: 0, updatedAt: 0, deadAt: NOW - 31 * 86_400_000,
    });
    const summary = await processNotificationOutbox(db, { now: NOW, config });
    expect(summary.cleaned).toBe(1);
    expect(fake.raw("notification_outbox/old-delivered")).toBeUndefined();
    expect(fake.raw("notification_outbox/old-dead")).toBeDefined();
  });

  it("notify enqueues + delivers; safeNotify never throws on delivery failure", async () => {
    const fake = new FakeFirestore();
    const db = asFirestore(fake);
    const summary = await notify(["u1", "u2"], input, { db, now: NOW, dedupeKey: "direct-1" });
    expect(summary).toMatchObject({ queued: 2, delivered: 2 });
    expect(fake.all("notifications")).toHaveLength(2);
    await expect(safeNotify("u1", input, { db, now: NOW, dedupeKey: "direct-1" })).resolves.toBe(true);
    expect(fake.all("notifications")).toHaveLength(2);
  });
});

describe("immediate delivery cap", () => {
  it("delivers one batch immediately and leaves the rest for the processor", async () => {
    const fake = new FakeFirestore();
    const db = asFirestore(fake);
    const recipients = Array.from({ length: 130 }, (_, i) => `user-${i}`);
    const summary = await notify(recipients, input, { db, now: NOW, dedupeKey: "big-club" });
    expect(summary.queued).toBe(130);
    expect(summary.delivered).toBe(100);
    expect(fake.all("notifications")).toHaveLength(100);
    const drained = await processNotificationOutbox(db, { now: NOW, config });
    expect(drained.delivered).toBe(30);
    expect(fake.all("notifications")).toHaveLength(130);
  });
});
