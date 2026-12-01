import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { readCache, writeCache } from './storage';

/** 先显示本地缓存，再拉取最新数据；页面每次获得焦点时自动刷新 */
export function useCachedQuery<T>(key: string, fetcher: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        const d = await fetcherRef.current();
        setData(d);
        setError(null);
        writeCache(key, d);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [key],
  );

  useEffect(() => {
    let alive = true;
    readCache<T>(key).then((c) => {
      if (alive && c) {
        setData((prev) => prev ?? c);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, [key]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const refresh = useCallback(() => load(true), [load]);
  return { data, loading, refreshing, error, refresh };
}
