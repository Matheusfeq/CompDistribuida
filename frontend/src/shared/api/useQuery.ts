import { useCallback, useEffect, useRef, useState } from 'react';

interface UseQueryOptions {
  enabled?: boolean;
  refetchIntervalMs?: number | false;
}

interface UseQueryResult<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/**
 * Camada enxuta de cache/consulta de dados de servidor no escopo da feature,
 * modelando carregamento, erro, refetch explícito e polling opcional sem poluir store global.
 */
export function useServerQuery<T>(
  queryKey: string,
  fetcher: () => Promise<T>,
  options: UseQueryOptions = {}
): UseQueryResult<T> {
  const { enabled = true, refetchIntervalMs = false } = options;
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [error, setError] = useState<string | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const execute = useCallback(async (isBackground = false) => {
    if (!isBackground) {
      setLoading(true);
    }
    setError(null);
    try {
      const result = await fetcherRef.current();
      setData(result);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao consultar servidor');
    } finally {
      if (!isBackground) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    void execute(false);
  }, [enabled, queryKey, execute]);

  useEffect(() => {
    if (!enabled || !refetchIntervalMs) return;
    const timer = setInterval(() => {
      void execute(true);
    }, refetchIntervalMs);
    return () => clearInterval(timer);
  }, [enabled, refetchIntervalMs, execute]);

  return {
    data,
    loading,
    error,
    refetch: () => execute(false),
  };
}
