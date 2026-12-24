import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Charge une ressource et la rafraîchit tant que l'écran est affiché.
 * Renvoie { data, error, loading, refreshing, reload }.
 */
export function usePoll(fetcher, deps = [], intervalMs = 5000) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const ref = useRef(fetcher);
  useEffect(() => {
    ref.current = fetcher;
  });
  const key = JSON.stringify(deps);

  const load = useCallback(async () => {
    try {
      setData(await ref.current());
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, []);

  const reload = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
      if (!intervalMs) return undefined;
      const t = setInterval(load, intervalMs);
      return () => clearInterval(t);
      // `key` relance le chargement quand les paramètres changent
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, intervalMs, key]),
  );

  return { data, error, loading, refreshing, reload };
}
