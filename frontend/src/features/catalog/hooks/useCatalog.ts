import { useMemo } from 'react';
import { sharedQueries } from '../../../shared/api/sharedQueries';
import { useServerQuery } from '../../../shared/api/useQuery';

export function useCatalog(busca: string, categoriaId: string) {
  const { data: catalogo, loading } = useServerQuery(
    `catalog:${busca}:${categoriaId}`,
    async () => {
      const [produtosRes, estoqueRes] = await Promise.all([
        sharedQueries.listarProdutos(busca, categoriaId),
        sharedQueries.listarEstoque().catch(() => []),
      ]);
      return {
        produtos: produtosRes.content ?? [],
        estoque: estoqueRes,
      };
    }
  );

  const estoqueMap = useMemo(() => {
    const mapa: Record<string, number> = {};
    for (const item of catalogo?.estoque ?? []) {
      mapa[item.produtoId] = item.disponivel;
    }
    return mapa;
  }, [catalogo?.estoque]);

  return {
    produtos: catalogo?.produtos ?? [],
    estoqueMap,
    carregandoInicial: loading && !catalogo,
  };
}
