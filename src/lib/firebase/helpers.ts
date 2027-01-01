import {
  documentId, getDocs, limit, orderBy, query, startAfter,
  type DocumentSnapshot, type Query, type QueryConstraint,
} from "firebase/firestore";
import {
  COLLECTION_SCHEMAS, parseFirestoreDoc, parseFirestoreDocs, type CoreCollection,
} from "@/lib/data/schemas";
import {
  collectPages, pageFromRows, resolvePageRequest,
  type Page, type PageRequest,
} from "@/lib/pagination";

/** Parse a snapshot against its collection schema; invalid docs return null. */
export function withId<T>(snap: DocumentSnapshot, collection?: CoreCollection): T | null {
  if (!snap.exists()) return null;
  if (!collection) return { id: snap.id, ...snap.data() } as T;
  return parseFirestoreDoc<T>(collection, COLLECTION_SCHEMAS[collection], snap.id, snap.data());
}

export interface ClientSort {
  field: string;
  direction?: "asc" | "desc";
}

/**
 * One bounded client page with stable ordering (sort field + document id).
 * There is deliberately no unbounded list helper: aggregates/exports use
 * `collectDocs`, user-facing lists use pages with a load-more control.
 */
export async function listDocsPage<T>(
  base: Query,
  collection: CoreCollection,
  sort: ClientSort[],
  request: PageRequest = {},
  opts: { injectIdAs?: string } = {},
): Promise<Page<T>> {
  const page = resolvePageRequest(request);
  const constraints: QueryConstraint[] = sort.map(({ field, direction = "asc" }) => orderBy(field, direction));
  constraints.push(orderBy(documentId(), sort.at(-1)?.direction ?? "asc"));
  if (page.cursor) {
    if (page.cursor.v.length !== sort.length) throw new Error("Invalid pagination cursor");
    constraints.push(startAfter(...page.cursor.v, page.cursor.id));
  }
  constraints.push(limit(page.limit + 1));
  const snap = await getDocs(query(base, ...constraints));
  const raw = pageFromRows(snap.docs, page.limit, (doc) => ({
    v: sort.map(({ field }) => doc.data()[field] as string | number | boolean),
    id: doc.id,
  }));
  return {
    items: parseFirestoreDocs<T>(
      collection, COLLECTION_SCHEMAS[collection],
      raw.items.map((d) => ({ id: d.id, data: opts.injectIdAs ? { ...d.data(), [opts.injectIdAs]: d.id } : d.data() })),
    ),
    nextCursor: raw.nextCursor,
    hasMore: raw.hasMore,
    limit: raw.limit,
  };
}

/** All matching docs via bounded pages; throws past the scan cap. */
export async function collectDocs<T>(
  base: Query,
  collection: CoreCollection,
  sort: ClientSort[],
  opts: { injectIdAs?: string } = {},
): Promise<T[]> {
  return collectPages((req) => listDocsPage<T>(base, collection, sort, req, opts));
}

/** Firestore rejects `undefined`; strip it so optional form fields can be passed straight through. */
export function clean<T extends object>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;
}
