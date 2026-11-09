import { useMemo } from 'react';
import { sharedQueries } from '../../../shared/api/sharedQueries';
import { useServerQuery } from '../../../shared/api/useQuery';
import { useSession } from '../../../shared/state/session';
import { ordersApi } from '../api/ordersApi';

export function useOrders() {
  const { autenticado } = useSession();

  const { data: pedidos, loading } = useServerQuery(
    'orders:meus-pedidos',
    () => ordersApi.listarMeusPedidos(),
    {
      enabled: autenticado,
      refetchIntervalMs: 2500,
    }
  );

  const { data: catalogoRes } = useServerQuery(
    'orders:catalogo-imagens',
    () => sharedQueries.listarProdutos(),
    { enabled: autenticado }
  );

  const imagensCatalogo = useMemo(() => {
    const mapa: Record<string, string | null | undefined> = {};
    for (const p of catalogoRes?.content ?? []) {
      mapa[p.id] = p.imagemUrl;
    }
    return mapa;
  }, [catalogoRes]);

  return {
    autenticado,
    listaPedidos: pedidos ?? [],
    imagensCatalogo,
    carregandoInicial: loading && !pedidos,
  };
}
