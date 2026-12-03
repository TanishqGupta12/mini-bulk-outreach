'use client';

import { useEffect } from 'react';

/** Calls `fn` immediately, then on an interval while the page is mounted. */
export function usePolling(fn: () => void | Promise<void>, intervalMs = 3000) {
  useEffect(() => {
    let cancelled = false;

    const run = () => {
      if (cancelled) return;
      void fn();
    };

    run();
    const timer = setInterval(run, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [fn, intervalMs]);
}
