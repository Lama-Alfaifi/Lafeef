"use client";

import { useState } from "react";
import { pageCountFor, paginate } from "@/utils/paginate";

/**
 * Client-side pagination for lists that are already loaded (filtering happens before this hook).
 * The page is clamped on read, so shrinking the list (e.g. after a search) never shows an empty page.
 */
export function usePagination<T>(items: readonly T[], pageSize = 10) {
  const [requested, setPage] = useState(1);
  const pageCount = pageCountFor(items.length, pageSize);
  const page = Math.min(requested, pageCount);
  return { page, setPage, pageCount, total: items.length, items: paginate(items, page, pageSize) };
}
