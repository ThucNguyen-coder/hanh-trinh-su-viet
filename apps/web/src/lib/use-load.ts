'use client';

import { useCallback, useEffect, useState } from 'react';
import { toApiError, type ApiError } from './api';

/** Loads data when the component mounts and whenever `reload` is called. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<ApiError>();
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let current = true;
    load().then(
      (value) => {
        if (!current) return;
        setData(value);
        setError(undefined);
      },
      (reason: unknown) => {
        if (current) setError(toApiError(reason));
      },
    );
    return () => {
      current = false;
    };
    // `load` is a new function on every render; `deps` says when it really changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  return { data, error, reload };
}
