import React, { useMemo } from 'react';
import { sharedQueries } from '../../../shared/api/sharedQueries';
import { useServerQuery } from '../../../shared/api/useQuery';
import { useCart } from '../../../shared/state/cart';
import { Card, designTokens } from '../../../shared/ui/primitives';
import { ProductCard } from './ProductCard';

interface CatalogPageProps {
  busca: string;
  categoriaId: string;
  onLimparFiltros: () => void;
  onIrParaCarrinho: () => void;
}

export const CatalogPage: React.FC<CatalogPageProps> = ({
  busca,
  categoriaId,
  onLimparFiltros,
  onIrParaCarrinho,
}) => {
  const { itens, adicionarUm } = useCart();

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

  const produtos = catalogo?.produtos ?? [];

  if (loading && !catalogo) {
    return (
      <Card className="py-12 text-center text-sm text-ink-muted">
        Carregando produtos do catálogo…
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {(busca || categoriaId) && (
        <div className="flex items-center justify-between text-sm text-ink-secondary">
          <span>
            {produtos.length} produto{produtos.length === 1 ? '' : 's'} encontrado
            {produtos.length === 1 ? '' : 's'}
          </span>
          <button
            type="button"
            onClick={onLimparFiltros}
            className="text-brand-navy font-semibold hover:underline text-xs cursor-pointer"
          >
            Limpar filtros
          </button>
        </div>
      )}

      <div className={designTokens.layout.productGrid}>
        {produtos.map((produto) => (
          <ProductCard
            key={produto.id}
            produto={produto}
            saldoEstoque={estoqueMap[produto.id] ?? 0}
            jaNoCarrinho={(itens[produto.id] ?? 0) > 0}
            onAdicionar={() => adicionarUm(produto.id)}
            onAbrirCarrinho={onIrParaCarrinho}
          />
        ))}
      </div>
    </div>
  );
};

export default CatalogPage;
