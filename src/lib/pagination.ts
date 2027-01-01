/** Shared cursor-pagination contract for API routes and client services. */

export const PAGE_DEFAULT_LIMIT = 50;
export const PAGE_MAX_LIMIT = 100;
/** Internal scans (aggregates/exports) read in bounded chunks up to this cap. */
export const SCAN_MAX_ITEMS = 10_000;
export const SCAN_CHUNK_SIZE = 100;

export type CursorValue = string | number | boolean;
export interface Cursor {
  /** Sort-field values of the last returned row, in orderBy order. */
  v: CursorValue[];
  id: string;
}
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
}
export interface PageRequest {
  limit?: number;
  cursor?: string | null;
}

export class PaginationError extends Error {
  readonly code = "invalid_pagination";
}

export function clampLimit(raw: unknown, fallback = PAGE_DEFAULT_LIMIT, max = PAGE_MAX_LIMIT): number {
  const n = typeof raw === "string" ? Number(raw) : typeof raw === "number" ? raw : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(1, Math.floor(n)));
}

/** Parses `?limit=&cursor=`; an invalid limit falls back, a bad cursor throws. */
export function parsePageParams(
  params: URLSearchParams,
  opts: { defaultLimit?: number; maxLimit?: number } = {},
): { limit: number; cursor: Cursor | null } {
  const rawCursor = params.get("cursor");
  return {
    limit: clampLimit(params.get("limit") ?? undefined, opts.defaultLimit, opts.maxLimit),
    cursor: rawCursor ? decodeCursor(rawCursor) : null,
  };
}

/** Validated page request from query params (bad cursor throws). */
export function pageRequestFromParams(params: URLSearchParams): PageRequest {
  const cursor = params.get("cursor");
  if (cursor) decodeCursor(cursor);
  return { limit: clampLimit(params.get("limit") ?? undefined), cursor };
}

export function resolvePageRequest(
  req: PageRequest = {},
  opts: { defaultLimit?: number; maxLimit?: number } = {},
): { limit: number; cursor: Cursor | null } {
  return {
    limit: clampLimit(req.limit, opts.defaultLimit, opts.maxLimit),
    cursor: req.cursor ? decodeCursor(req.cursor) : null,
  };
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach((b) => { binary += String.fromCharCode(b); });
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): string {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Opaque cursor: clients only pass it back, never construct one. */
export function encodeCursor(cursor: Cursor): string {
  return toBase64Url(JSON.stringify(cursor));
}

export function decodeCursor(raw: string): Cursor {
  try {
    if (!raw || raw.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(raw)) throw new Error("shape");
    const parsed: unknown = JSON.parse(fromBase64Url(raw));
    if (typeof parsed !== "object" || parsed === null) throw new Error("shape");
    const { v, id } = parsed as { v?: unknown; id?: unknown };
    if (!Array.isArray(v) || v.length > 4 || typeof id !== "string" || !id || id.length > 256) {
      throw new Error("shape");
    }
    if (!v.every((x) => typeof x === "string" || typeof x === "boolean"
      || (typeof x === "number" && Number.isFinite(x)))) throw new Error("shape");
    return { v: v as CursorValue[], id };
  } catch {
    throw new PaginationError("Invalid pagination cursor");
  }
}

/** Splits into chunks of at most `size` (Firestore `in`/batch limits). */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const n = Math.max(1, Math.floor(size));
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += n) out.push(items.slice(i, i + n));
  return out;
}

/**
 * Follows cursors in bounded chunks. Throws past `maxItems` instead of
 * silently returning a truncated aggregate/export.
 */
export async function collectPages<T>(
  fetchPage: (req: PageRequest) => Promise<Page<T>>,
  opts: { maxItems?: number; chunkSize?: number } = {},
): Promise<T[]> {
  const maxItems = opts.maxItems ?? SCAN_MAX_ITEMS;
  const items: T[] = [];
  let cursor: string | null = null;
  for (;;) {
    const page = await fetchPage({ limit: opts.chunkSize ?? SCAN_CHUNK_SIZE, cursor });
    items.push(...page.items);
    if (items.length > maxItems) {
      throw new PaginationError(`Result exceeds the ${maxItems}-item scan limit; narrow the query`);
    }
    if (!page.hasMore || !page.nextCursor) return items;
    if (page.nextCursor === cursor) throw new PaginationError("Pagination cursor did not advance");
    cursor = page.nextCursor;
  }
}

/** Builds a page from `limit + 1` fetched rows (the extra row proves hasMore). */
export function pageFromRows<T>(
  rows: readonly T[],
  limit: number,
  cursorOf: (row: T) => Cursor,
): Page<T> {
  const items = rows.slice(0, limit);
  const hasMore = rows.length > limit;
  return {
    items,
    hasMore,
    limit,
    nextCursor: hasMore && items.length ? encodeCursor(cursorOf(items[items.length - 1]!)) : null,
  };
}
