import React from 'react';
import {
  formatarMoeda,
  obterPrecoPorTipo,
  Produto,
  TIPO_ATACADO,
  TIPO_VAREJO,
} from '../../../shared/model/catalog';
import {
  Button,
  designTokens,
  PriceTag,
  ProductImage,
} from '../../../shared/ui/primitives';

interface ProductCardProps {
  produto: Produto;
  saldoEstoque: number;
  jaNoCarrinho: boolean;
  onAdicionar: () => void;
  onAbrirCarrinho: () => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  produto,
  saldoEstoque,
  jaNoCarrinho,
  onAdicionar,
  onAbrirCarrinho,
}) => {
  const precoVarejo = obterPrecoPorTipo(produto, TIPO_VAREJO) ?? 0;
  const precoAtacado = obterPrecoPorTipo(produto, TIPO_ATACADO);
  const descontoPct =
    precoAtacado != null && precoVarejo > 0
      ? Math.round(((precoVarejo - precoAtacado) / precoVarejo) * 100)
      : 0;

  return (
    <article className={designTokens.surface.productCard}>
      <div className="relative h-48 bg-bg-muted overflow-hidden border-b border-border-subtle">
        <ProductImage
          src={produto.imagemUrl}
          alt={produto.nome}
          className="w-full h-full group-hover:scale-105 transition-transform duration-300"
        />
        {descontoPct > 0 && produto.qtAtacado != null && (
          <span className="absolute top-2.5 left-2.5 bg-brand-amber text-brand-black text-[11px] font-bold px-2 py-0.5 rounded-sm shadow-2xs">
            -{descontoPct}% atacado
          </span>
        )}
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-1.5">
          <h3 className="text-sm font-medium text-brand-black line-clamp-2 leading-snug">
            {produto.nome}
          </h3>
          {produto.descricao && (
            <p className="text-xs text-ink-muted line-clamp-1">{produto.descricao}</p>
          )}

          <div className="pt-1.5">
            <PriceTag value={precoVarejo} size="lg" />

            {precoAtacado != null && produto.qtAtacado != null && (
              <p className="mt-1.5 text-xs font-medium text-brand-navy bg-brand-amber-soft px-2 py-1 rounded-sm inline-block">
                {formatarMoeda(precoAtacado)}/un. a partir de {produto.qtAtacado} un.
              </p>
            )}
          </div>
        </div>

        <div>
          {saldoEstoque <= 0 ? (
            <Button variant="ghost" size="md" disabled className="w-full">
              Indisponível
            </Button>
          ) : jaNoCarrinho ? (
            <Button variant="accent" size="md" className="w-full" onClick={onAbrirCarrinho}>
              Ver no carrinho
            </Button>
          ) : (
            <Button variant="primary" size="md" className="w-full" onClick={onAdicionar}>
              Adicionar ao carrinho
            </Button>
          )}
        </div>
      </div>
    </article>
  );
};
