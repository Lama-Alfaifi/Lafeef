"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toUserMessage } from "@/lib/errors";
import type { Page, PageRequest } from "@/lib/pagination";

/**
 * Cursor-paged list state: first page on mount/deps change, `loadMore`
 * appends the next server page. Stale responses are ignored.
 */
export function usePagedList<T>(
  fetchPage: (req: PageRequest) => Promise<Page<T>>,
  deps: unknown[],
  pageSize = 30,
) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const cursorRef = useRef<string | null>(null);
  const generationRef = useRef(0);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;

  const reload = useCallback(() => {
    const generation = ++generationRef.current;
    setLoading(true);
    setError(null);
    cursorRef.current = null;
    fetchRef.current({ limit: pageSize })
      .then((page) => {
        if (generationRef.current !== generation) return;
        setItems(page.items);
        setHasMore(page.hasMore);
        cursorRef.current = page.nextCursor;
      })
      .catch((e: unknown) => {
        console.error(e);
        if (generationRef.current === generation) setError(toUserMessage(e));
      })
      .finally(() => {
        if (generationRef.current === generation) setLoading(false);
      });
  }, [pageSize]);

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, reload]);

  const loadMore = useCallback(() => {
    if (loadingMore || !hasMore || !cursorRef.current) return;
    const generation = generationRef.current;
    setLoadingMore(true);
    fetchRef.current({ limit: pageSize, cursor: cursorRef.current })
      .then((page) => {
        if (generationRef.current !== generation) return;
        setItems((prev) => [...prev, ...page.items]);
        setHasMore(page.hasMore);
        cursorRef.current = page.nextCursor;
      })
      .catch((e: unknown) => {
        console.error(e);
        if (generationRef.current === generation) setError(toUserMessage(e));
      })
      .finally(() => setLoadingMore(false));
  }, [hasMore, loadingMore, pageSize]);

  return { items, loading, loadingMore, error, hasMore, loadMore, reload };
}
