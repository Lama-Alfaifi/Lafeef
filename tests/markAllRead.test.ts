import { describe, expect, it, vi } from "vitest";

const batches = vi.hoisted(() => [] as { updates: string[]; committed: boolean }[]);

vi.mock("@/lib/firebase/client", () => ({ db: {} }));
vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  doc: (_db: unknown, _collection: string, id: string) => ({ id }),
  getCountFromServer: vi.fn(),
  limit: vi.fn(),
  onSnapshot: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  updateDoc: vi.fn(),
  where: vi.fn(),
  writeBatch: () => {
    const batch = {
      updates: [] as string[],
      committed: false,
      update(ref: { id: string }) { batch.updates.push(ref.id); },
      async commit() { batch.committed = true; },
    };
    batches.push(batch);
    return batch;
  },
}));

import { MARK_ALL_READ_CHUNK, markAllRead } from "@/services/notifications";
import type { AppNotification } from "@/types";

const notification = (i: number, read = false): AppNotification => ({
  id: `n${i}`, userId: "u1", type: "x", title: "t", body: "b", read, createdAt: i,
});

describe("markAllRead", () => {
  it("chunks writes under the Firestore batch limit and skips read items", async () => {
    batches.length = 0;
    const items = [
      ...Array.from({ length: 950 }, (_, i) => notification(i)),
      notification(9999, true),
    ];
    await markAllRead(items);
    expect(MARK_ALL_READ_CHUNK).toBeLessThan(500);
    expect(batches.map((b) => b.updates.length)).toEqual([400, 400, 150]);
    expect(batches.every((b) => b.committed)).toBe(true);
    expect(batches.flatMap((b) => b.updates)).not.toContain("n9999");
  });

  it("does nothing when everything is already read", async () => {
    batches.length = 0;
    await markAllRead([notification(1, true)]);
    expect(batches).toEqual([]);
  });
});
