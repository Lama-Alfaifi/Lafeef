"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toUserMessage } from "@/lib/errors";

export interface AsyncState<T> {
  data: T | undefined;
  loading: boolean;
  /** User-safe message (never a raw Firebase/runtime error). */
  error: string | null;
  reload: () => void;
}

/** Runs `fn` on mount and whenever `deps` change; `reload()` re-runs it. Ignores stale results. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fnRef.current()
      .then((d) => !cancelled && setData(d))
      .catch((e: unknown) => {
        console.error(e); // technical detail stays in the console
        if (!cancelled) setError(toUserMessage(e));
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, loading, error, reload };
}
