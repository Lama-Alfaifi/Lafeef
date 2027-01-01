import "server-only";
import { FieldPath, type Query, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import {
  PaginationError, SCAN_MAX_ITEMS, pageFromRows,
  type Cursor, type Page,
} from "@/lib/pagination";

export interface SortField {
  field: string;
  direction?: "asc" | "desc";
}

export interface RawPage {
  docs: QueryDocumentSnapshot[];
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
}

function ordered(query: Query, sort: SortField[], cursor: Cursor | null): Query {
  let q = query;
  for (const { field, direction = "asc" } of sort) q = q.orderBy(field, direction);
  // Document id is the stable tie-breaker for equal sort values.
  const idDirection = sort.at(-1)?.direction ?? "asc";
  q = q.orderBy(FieldPath.documentId(), idDirection);
  if (cursor) {
    if (cursor.v.length !== sort.length) throw new PaginationError("Invalid pagination cursor");
    q = q.startAfter(...cursor.v, cursor.id);
  }
  return q;
}

const cursorOf = (sort: SortField[]) => (doc: QueryDocumentSnapshot): Cursor => ({
  v: sort.map(({ field }) => doc.data()[field] as string | number | boolean),
  id: doc.id,
});

/** One bounded page (limit + 1 rows fetched) with stable ordering. */
export async function queryPage(
  query: Query,
  sort: SortField[],
  page: { limit: number; cursor: Cursor | null },
): Promise<RawPage> {
  const snap = await ordered(query, sort, page.cursor).limit(page.limit + 1).get();
  const result = pageFromRows(snap.docs, page.limit, cursorOf(sort));
  return { docs: result.items, nextCursor: result.nextCursor, hasMore: result.hasMore, limit: result.limit };
}

/** Maps a raw page, dropping rows the mapper rejects (invalid legacy docs). */
export function mapPage<T>(raw: RawPage, map: (doc: QueryDocumentSnapshot) => T | null): Page<T> {
  return {
    items: raw.docs.flatMap((doc) => {
      const item = map(doc);
      return item === null ? [] : [item];
    }),
    nextCursor: raw.nextCursor,
    hasMore: raw.hasMore,
    limit: raw.limit,
  };
}

/**
 * Full scan in bounded chunks for correctness-critical internal reads
 * (pipeline, cron, fan-out). Throws past the cap instead of truncating.
 */
export async function scanAll(
  query: Query,
  sort: SortField[],
  opts: { chunkSize?: number; maxItems?: number } = {},
): Promise<QueryDocumentSnapshot[]> {
  const chunkSize = Math.min(500, Math.max(1, opts.chunkSize ?? 500));
  const maxItems = opts.maxItems ?? SCAN_MAX_ITEMS;
  const docs: QueryDocumentSnapshot[] = [];
  let cursor: Cursor | null = null;
  for (;;) {
    const page = await queryPage(query, sort, { limit: chunkSize, cursor });
    docs.push(...page.docs);
    if (docs.length > maxItems) {
      throw new PaginationError(`Result exceeds the ${maxItems}-item scan limit; narrow the query`);
    }
    if (!page.hasMore || !page.docs.length) return docs;
    cursor = cursorOf(sort)(page.docs[page.docs.length - 1]!);
  }
}
