"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyDataRefreshPatch,
  DATA_REFRESH_EVENT,
  parseDataRefreshDetail,
} from "@/lib/refresh";

export function useRemote<T>(
  feature: string | readonly string[],
  load: () => Promise<T>,
  enabled: boolean,
) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);
  const loaded = useRef(false);
  const requestId = useRef(0);
  const reload = useCallback(() => setTick((value) => value + 1), []);

  useEffect(() => {
    if (!enabled) {
      setData(null);
      setError(null);
      setReady(true);
      loaded.current = false;
      return;
    }
    const id = ++requestId.current;
    if (!loaded.current) {
      setReady(false);
      setError(null);
    }
    load()
      .then((value) => {
        if (id !== requestId.current) return;
        setData(value);
        setError(null);
        loaded.current = true;
      })
      .catch((err: unknown) => {
        if (id !== requestId.current) return;
        if (!loaded.current) setData(null);
        setError(err instanceof Error ? err.message : "Request failed");
      })
      .finally(() => {
        if (id === requestId.current) setReady(true);
      });
  }, [enabled, load, tick]);

  const features = (Array.isArray(feature) ? feature : [feature]).join("\0");

  useEffect(() => {
    const names = features.split("\0");
    const onRefresh = (event: Event) => {
      const detail = parseDataRefreshDetail((event as CustomEvent<unknown>).detail);
      if (!detail) return;
      if (detail.feature !== "*" && !names.includes(detail.feature)) return;

      if (detail.upsert || detail.removeId) {
        setData((prev) => applyDataRefreshPatch(prev, detail));
        loaded.current = true;
        setError(null);
        setReady(true);
      }
      reload();
    };
    window.addEventListener(DATA_REFRESH_EVENT, onRefresh);
    return () => window.removeEventListener(DATA_REFRESH_EVENT, onRefresh);
  }, [features, reload]);

  return { data, setData, error, ready, reload };
}
