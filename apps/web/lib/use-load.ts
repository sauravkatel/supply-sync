"use client";

import { useCallback, useEffect, useState } from "react";

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function useLoad<T>(fn: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(() => {
    setError(undefined);
    return fn().then(setData, (e: unknown) => setError(errMsg(e)));
  }, [fn]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, error, reload, loading: !data && !error };
}
