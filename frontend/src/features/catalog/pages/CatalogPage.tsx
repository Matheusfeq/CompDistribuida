import React from 'react';
import { useCart } from '../../../shared/state/cart';
import { Card, designTokens } from '../../../shared/ui/primitives';
import { ProductCard } from '../components/ProductCard';
import { useCatalog } from '../hooks/useCatalog';

type CatalogPageProps = {
  busca: string;
  categoriaId: string;
  onLimparFiltros: () => void;
  onIrParaCarrinho: () => void;
};

export const CatalogPage: React.FC<CatalogPageProps> = ({
  busca,
  categoriaId,
  onLimparFiltros,
  onIrParaCarrinho,
}) => {
  const { itens, adicionarUm } = useCart();
  const { produtos, estoqueMap, carregandoInicial } = useCatalog(busca, categoriaId);

  if (carregandoInicial) {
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
