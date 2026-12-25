'use client';

import { useEffect, useRef } from 'react';

/**
 * Turns the browser's Back button into a question (US-20 AC4): an extra history
 * entry absorbs the first press, then the caller decides.
 */
export function useLeaveGuard(active: boolean, onBack: () => void): void {
  const callback = useRef(onBack);
  useEffect(() => {
    callback.current = onBack;
  });
  useEffect(() => {
    if (!active) return;
    const guard = () => window.history.pushState(null, '', window.location.href);
    guard();
    const onPop = () => {
      guard();
      callback.current();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [active]);
}
