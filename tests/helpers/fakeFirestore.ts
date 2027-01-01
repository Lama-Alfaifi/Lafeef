type Data = Record<string, unknown>;
type Write = { kind: "set" | "update" | "delete"; path: string; data?: Data; merge?: boolean };

const clone = <T>(value: T): T => structuredClone(value);
const isDelete = (value: unknown) =>
  typeof value === "object" && value !== null && value.constructor?.name === "DeleteTransform";

function clean(data: Data): Data {
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
}

export class FakeSnapshot {
  constructor(private store: FakeFirestore, readonly ref: FakeRef, private value: Data | undefined) {}
  get id() { return this.ref.id; }
  get exists() { return this.value !== undefined; }
  data(): Data | undefined { return this.value === undefined ? undefined : clone(this.value); }
}

export class FakeQuerySnapshot {
  constructor(readonly docs: FakeSnapshot[]) {}
  get empty() { return this.docs.length === 0; }
  get size() { return this.docs.length; }
}

export class FakeRef {
  constructor(private store: FakeFirestore, readonly path: string) {}
  get id() { return this.path.split("/").at(-1)!; }
  async get() { return this.store.snapshot(this); }
  async set(data: Data, options?: { merge?: boolean }) { this.store.apply({ kind: "set", path: this.path, data: clean(data), merge: options?.merge }); }
  async update(data: Data) { this.store.apply({ kind: "update", path: this.path, data: clean(data) }); }
  async delete() { this.store.apply({ kind: "delete", path: this.path }); }
}

export type FakeFilter = [string, string, unknown];

export type FakeOrder = { field: string; direction: "asc" | "desc" };

export class FakeQuery {
  constructor(
    protected store: FakeFirestore,
    protected collectionName: string,
    protected filters: FakeFilter[] = [],
    protected limitCount?: number,
    protected orders: FakeOrder[] = [],
    protected startAfterValues?: unknown[],
  ) {}
  private clone(patch: Partial<{ filters: FakeFilter[]; limitCount: number; orders: FakeOrder[]; startAfterValues: unknown[] }>) {
    return new FakeQuery(this.store, this.collectionName,
      patch.filters ?? this.filters, patch.limitCount ?? this.limitCount,
      patch.orders ?? this.orders, patch.startAfterValues ?? this.startAfterValues);
  }
  where(field: string, op: string, value: unknown) {
    if (!["==", "<=", ">=", "<", ">", "in"].includes(op)) throw new Error(`FakeFirestore does not support ${op}`);
    return this.clone({ filters: [...this.filters, [field, op, value]] });
  }
  orderBy(field: unknown, direction: "asc" | "desc" = "asc") {
    // FieldPath.documentId() is not a string; normalize it to __name__.
    const name = typeof field === "string" ? field : "__name__";
    return this.clone({ orders: [...this.orders, { field: name, direction }] });
  }
  startAfter(...values: unknown[]) { return this.clone({ startAfterValues: values }); }
  limit(n: number) { return this.clone({ limitCount: n }); }
  async get() { return this.store.query(this.collectionName, this.filters, this.limitCount, this.orders, this.startAfterValues); }
  count() {
    return { get: async () => ({ data: () => ({ count: (this.store.query(this.collectionName, this.filters)).size }) }) };
  }
}

export class FakeCollection extends FakeQuery {
  private counter = 0;
  doc(id?: string) {
    return new FakeRef(this.store, `${this.collectionName}/${id ?? `auto-${++this.counter}-${Math.random().toString(36).slice(2, 8)}`}`);
  }
  async add(data: Data) {
    const ref = this.doc();
    await ref.set(data);
    return ref;
  }
}

class FakeTransaction {
  writes: Write[] = [];
  constructor(private store: FakeFirestore) {}
  private overlay(path: string): Data | undefined {
    let value = this.store.raw(path);
    for (const write of this.writes.filter((w) => w.path === path)) {
      if (write.kind === "delete") value = undefined;
      else if (write.kind === "set") value = write.merge ? { ...(value ?? {}), ...clone(write.data ?? {}) } : clone(write.data ?? {});
      else value = { ...(value ?? {}), ...clone(write.data ?? {}) };
    }
    return value;
  }
  async get(target: FakeRef | FakeQuery): Promise<any> {
    if (target instanceof FakeRef) return new FakeSnapshot(this.store, target, this.overlay(target.path));
    const snap = await target.get();
    // Re-read through the overlay so staged writes are visible in this transaction.
    const docs = snap.docs
      .map((d) => new FakeSnapshot(this.store, d.ref, this.overlay(d.ref.path)))
      .filter((d) => d.exists);
    return new FakeQuerySnapshot(docs);
  }
  set(ref: FakeRef, data: Data, options?: { merge?: boolean }) { this.writes.push({ kind: "set", path: ref.path, data: clean(data), merge: options?.merge }); return this; }
  update(ref: FakeRef, data: Data) { this.writes.push({ kind: "update", path: ref.path, data: clean(data) }); return this; }
  delete(ref: FakeRef) { this.writes.push({ kind: "delete", path: ref.path }); return this; }
}

class FakeBatch {
  writes: Write[] = [];
  set(ref: FakeRef, data: Data, options?: { merge?: boolean }) { this.writes.push({ kind: "set", path: ref.path, data: clean(data), merge: options?.merge }); return this; }
  update(ref: FakeRef, data: Data) { this.writes.push({ kind: "update", path: ref.path, data: clean(data) }); return this; }
  delete(ref: FakeRef) { this.writes.push({ kind: "delete", path: ref.path }); return this; }
  constructor(private store: FakeFirestore) {}
  async commit() { this.writes.forEach((w) => this.store.apply(w)); }
}

/** In-memory Firestore double with serialized transactions for domain tests. */
export class FakeFirestore {
  private docs = new Map<string, Data>();
  private queue: Promise<unknown> = Promise.resolve();

  seed(path: string, data: Data) { this.docs.set(path, clone(clean(data))); return this; }
  raw(path: string): Data | undefined {
    const value = this.docs.get(path);
    return value === undefined ? undefined : clone(value);
  }
  all(collectionName: string): { id: string; data: Data }[] {
    return [...this.docs.entries()]
      .filter(([path]) => path.startsWith(`${collectionName}/`) && !path.slice(collectionName.length + 1).includes("/"))
      .map(([path, data]) => ({ id: path.split("/").at(-1)!, data: clone(data) }));
  }
  doc(path: string) { return new FakeRef(this, path); }
  collection(name: string) { return new FakeCollection(this, name); }
  batch() { return new FakeBatch(this); }
  snapshot(ref: FakeRef) { return new FakeSnapshot(this, ref, this.raw(ref.path)); }
  query(
    collectionName: string,
    filters: FakeFilter[],
    limitCount?: number,
    orders: FakeOrder[] = [],
    startAfterValues?: unknown[],
  ) {
    let rows = this.all(collectionName).filter(({ data }) =>
      filters.every(([field, op, value]) => {
        const actual = data[field] as never;
        if (op === "==") return actual === value;
        if (op === "<=") return actual <= (value as never);
        if (op === ">=") return actual >= (value as never);
        if (op === "<") return actual < (value as never);
        if (op === ">") return actual > (value as never);
        if (op === "in") return Array.isArray(value) && value.includes(actual);
        return false;
      }),
    );
    // Like Firestore, orderBy excludes documents missing the field.
    for (const order of orders) {
      if (order.field !== "__name__") rows = rows.filter(({ data }) => data[order.field] !== undefined);
    }
    const valueOf = (row: { id: string; data: Data }, field: string) =>
      field === "__name__" ? row.id : row.data[field];
    const compare = (a: { id: string; data: Data }, b: { id: string; data: Data }) => {
      for (const order of orders) {
        const x = valueOf(a, order.field) as never;
        const y = valueOf(b, order.field) as never;
        if (x !== y) return (x < y ? -1 : 1) * (order.direction === "desc" ? -1 : 1);
      }
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    };
    if (orders.length) rows.sort(compare);
    if (startAfterValues) {
      const cursor: { id: string; data: Data } = { id: String(startAfterValues.at(-1)), data: {} };
      orders.slice(0, -1).forEach((order, i) => { cursor.data[order.field] = startAfterValues[i]; });
      if (orders.at(-1)?.field !== "__name__") {
        orders.forEach((order, i) => { cursor.data[order.field] = startAfterValues[i]; });
        cursor.id = "";
      }
      rows = rows.filter((row) => compare(row, cursor) > 0);
    }
    if (limitCount !== undefined) rows = rows.slice(0, limitCount);
    return new FakeQuerySnapshot(rows.map(({ id, data }) => new FakeSnapshot(this, this.doc(`${collectionName}/${id}`), data)));
  }
  async getAll(...refs: FakeRef[]) { return refs.map((ref) => this.snapshot(ref)); }
  apply(write: Write) {
    if (write.kind === "delete") { this.docs.delete(write.path); return; }
    const current = this.docs.get(write.path) ?? {};
    const next: Data = write.kind === "set" && !write.merge ? {} : { ...current };
    for (const [key, value] of Object.entries(write.data ?? {})) {
      if (isDelete(value)) delete next[key];
      else next[key] = clone(value);
    }
    this.docs.set(write.path, next);
  }
  runTransaction<T>(fn: (tx: FakeTransaction) => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const tx = new FakeTransaction(this);
      const result = await fn(tx);
      tx.writes.forEach((w) => this.apply(w));
      return result;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }
}

export const asFirestore = (fake: FakeFirestore) => fake as never;
