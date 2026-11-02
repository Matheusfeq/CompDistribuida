import React, { useMemo, useState } from 'react';
import { sharedQueries } from '../../../shared/api/sharedQueries';
import { useServerQuery } from '../../../shared/api/useQuery';
import {
  formatarMoeda,
  obterPrecoPorTipo,
  Produto,
  resolverPrecoAplicado,
  TIPO_ATACADO,
  TIPO_VAREJO,
} from '../../../shared/model/catalog';
import { useCart } from '../../../shared/state/cart';
import { useSession } from '../../../shared/state/session';
import { useToast } from '../../../shared/state/toast';
import {
  Badge,
  Button,
  Card,
  PriceTag,
  ProductImage,
  QuantityStepper,
  Select,
} from '../../../shared/ui/primitives';
import { checkoutApi } from '../api/checkoutApi';

interface CheckoutPageProps {
  onIrParaCatalogo: () => void;
  onIrParaConta: () => void;
  onPedidoCriado: () => void;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({
  onIrParaCatalogo,
  onIrParaConta,
  onPedidoCriado,
}) => {
  const { itens, totalUnidades, definirQuantidade, limparCarrinho } = useCart();
  const { autenticado, enderecoAtivo, definirEnderecoAtivo } = useSession();
  const { mostrarAviso } = useToast();
  const [submetendo, setSubmetendo] = useState(false);

  const { data: dadosCatalogo } = useServerQuery('checkout:catalog', async () => {
    const [prodRes, estRes] = await Promise.all([
      sharedQueries.listarProdutos(),
      sharedQueries.listarEstoque().catch(() => []),
    ]);
    return { produtos: prodRes.content ?? [], estoque: estRes };
  });

  const { data: enderecos } = useServerQuery(
    'checkout:enderecos',
    () => sharedQueries.listarEnderecosUsuario(),
    { enabled: autenticado }
  );

  const enderecoSelecionado = useMemo(() => {
    if (!enderecos || enderecos.length === 0) return null;
    if (enderecoAtivo) {
      const encontrado = enderecos.find((e) => e.id === enderecoAtivo.id);
      if (encontrado) return encontrado;
    }
    return enderecos[0];
  }, [enderecos, enderecoAtivo]);

  const { data: fretePreview } = useServerQuery(
    `checkout:frete:${enderecoSelecionado?.cep ?? ''}`,
    () => checkoutApi.calcularFrete(enderecoSelecionado!.cep),
    { enabled: Boolean(enderecoSelecionado?.cep) }
  );

  const { produtosPorId, estoquePorId } = useMemo(() => {
    const pMap: Record<string, Produto> = {};
    const eMap: Record<string, number> = {};
    for (const p of dadosCatalogo?.produtos ?? []) pMap[p.id] = p;
    for (const e of dadosCatalogo?.estoque ?? []) eMap[e.produtoId] = e.disponivel;
    return { produtosPorId: pMap, estoquePorId: eMap };
  }, [dadosCatalogo]);

  const itensDetalhados = useMemo(() => {
    return Object.entries(itens)
      .map(([produtoId, quantidade]) => {
        const produto = produtosPorId[produtoId];
        if (!produto) return null;
        const precoVarejo = obterPrecoPorTipo(produto, TIPO_VAREJO) ?? 0;
        const resolvido = resolverPrecoAplicado(produto, quantidade);
        return {
          produto,
          quantidade,
          precoVarejo,
          ...resolvido,
          subtotal: resolvido.precoUnitario * quantidade,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [itens, produtosPorId]);

  const resumo = useMemo(() => {
    const subtotalBrutoVarejo = itensDetalhados.reduce(
      (acc, i) => acc + i.precoVarejo * i.quantidade,
      0
    );
    const subtotalItens = itensDetalhados.reduce((acc, i) => acc + i.subtotal, 0);
    const economiaAtacado = itensDetalhados.reduce((acc, i) => acc + i.economiaTotal, 0);
    const valorFrete = fretePreview ? Number(fretePreview.valor) : 0;
    return {
      subtotalBrutoVarejo,
      subtotalItens,
      economiaAtacado,
      valorFrete,
      total: subtotalItens + valorFrete,
    };
  }, [itensDetalhados, fretePreview]);

  const finalizarCompra = async () => {
    if (!autenticado) {
      mostrarAviso('erro', 'Entre na sua conta para concluir a compra.');
      onIrParaConta();
      return;
    }
    if (!enderecoSelecionado) {
      mostrarAviso('erro', 'Cadastre um endereço de entrega para continuar.');
      onIrParaConta();
      return;
    }
    setSubmetendo(true);
    try {
      const { id: _ignorado, ...snapshot } = enderecoSelecionado;
      await checkoutApi.submeterPedido({
        enderecoEntrega: snapshot,
        itens: itensDetalhados.map((i) => ({
          produtoId: i.produto.id,
          quantidade: i.quantidade,
        })),
      });
      limparCarrinho();
      mostrarAviso('ok', 'Compra realizada! Acompanhe o processamento em Minhas compras.');
      onPedidoCriado();
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Erro ao finalizar compra');
    } finally {
      setSubmetendo(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-8 space-y-4">
        <Card className="p-0 overflow-hidden">
          <div className="px-6 py-4 border-b border-border-subtle flex items-center justify-between">
            <h2 className="text-base font-semibold text-brand-black">
              Carrinho de compras ({totalUnidades})
            </h2>
            {itensDetalhados.length > 0 && (
              <button
                type="button"
                onClick={onIrParaCatalogo}
                className="text-xs font-semibold text-brand-navy hover:underline cursor-pointer"
              >
                Continuar comprando
              </button>
            )}
          </div>

          {itensDetalhados.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-base font-semibold text-brand-black">Seu carrinho está vazio</p>
              <p className="text-sm text-ink-muted">
                Explore o catálogo e aproveite condições especiais em compras no atacado.
              </p>
              <Button variant="accent" onClick={onIrParaCatalogo}>
                Explorar produtos
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border-subtle">
              {itensDetalhados.map((item) => {
                const saldo = estoquePorId[item.produto.id] ?? 0;
                const faltamParaAtacado =
                  item.produto.qtAtacado != null ? item.produto.qtAtacado - item.quantidade : 0;
                const precoAtacado = obterPrecoPorTipo(item.produto, TIPO_ATACADO);

                return (
                  <div
                    key={item.produto.id}
                    className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-4 flex-1">
                      <ProductImage
                        src={item.produto.imagemUrl}
                        alt={item.produto.nome}
                        className="w-18 h-18 rounded-md border border-border-subtle shrink-0"
                      />
                      <div className="space-y-1.5">
                        <h3 className="text-sm font-semibold text-brand-black">
                          {item.produto.nome}
                        </h3>
                        {item.tipo === TIPO_ATACADO ? (
                          <Badge variant="amber">Preço de atacado aplicado</Badge>
                        ) : (
                          faltamParaAtacado > 0 &&
                          precoAtacado != null && (
                            <p className="text-xs text-ink-secondary">
                              Adicione mais <strong>{faltamParaAtacado} un.</strong> para pagar{' '}
                              <strong>{formatarMoeda(precoAtacado)}/un.</strong>
                            </p>
                          )
                        )}
                        <div>
                          <button
                            type="button"
                            onClick={() => definirQuantidade(item.produto.id, 0)}
                            className="text-xs font-medium text-ink-muted hover:text-danger-text cursor-pointer"
                          >
                            Remover item
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-6">
                      <div className="flex flex-col items-center gap-1">
                        <QuantityStepper
                          value={item.quantidade}
                          max={saldo}
                          onChange={(n) => definirQuantidade(item.produto.id, n, saldo)}
                        />
                        <span className="text-[11px] text-ink-muted">{saldo} disponíveis</span>
                      </div>

                      <div className="text-right min-w-28">
                        {item.tipo === TIPO_ATACADO && (
                          <span className="block text-xs text-ink-muted line-through">
                            {formatarMoeda(item.precoVarejo * item.quantidade)}
                          </span>
                        )}
                        <PriceTag value={item.subtotal} size="md" />
                        <span className="block text-[11px] text-ink-muted mt-0.5">
                          {formatarMoeda(item.precoUnitario)} cada
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <div className="lg:col-span-4">
        <Card className="sticky top-6 space-y-4">
          <h2 className="text-base font-semibold text-brand-black pb-3 border-b border-border-subtle">
            Resumo do pedido
          </h2>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-ink-secondary">
              <span>Produtos ({totalUnidades})</span>
              <span>{formatarMoeda(resumo.subtotalBrutoVarejo)}</span>
            </div>

            {resumo.economiaAtacado > 0 && (
              <div className="flex justify-between text-brand-navy font-semibold">
                <span>Economia no atacado</span>
                <span>− {formatarMoeda(resumo.economiaAtacado)}</span>
              </div>
            )}

            <div className="flex justify-between text-ink-secondary">
              <span>
                Frete
                {fretePreview ? ` (${fretePreview.prazoDias} dias úteis)` : ''}
              </span>
              <span className={fretePreview ? 'text-brand-black font-medium' : 'text-ink-muted'}>
                {fretePreview ? formatarMoeda(resumo.valorFrete) : 'A calcular'}
              </span>
            </div>
          </div>

          {autenticado && (
            <div className="pt-2 border-t border-border-subtle">
              {enderecos && enderecos.length > 0 ? (
                <Select
                  label="Endereço de entrega"
                  value={enderecoSelecionado?.id ?? ''}
                  onChange={(e) => {
                    const novo = enderecos.find((end) => end.id === e.target.value) ?? null;
                    definirEnderecoAtivo(novo);
                  }}
                >
                  {enderecos.map((end) => (
                    <option key={end.id} value={end.id}>
                      {end.logradouro}, {end.numero} — {end.cidade}/{end.uf}
                    </option>
                  ))}
                </Select>
              ) : (
                <Button variant="secondary" size="sm" className="w-full" onClick={onIrParaConta}>
                  Cadastrar endereço de entrega
                </Button>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-border-subtle flex items-baseline justify-between">
            <span className="text-base font-semibold">Total</span>
            <PriceTag value={resumo.total} size="lg" />
          </div>

          <Button
            variant="accent"
            size="lg"
            className="w-full"
            disabled={itensDetalhados.length === 0 || submetendo}
            onClick={finalizarCompra}
          >
            {submetendo ? 'Processando…' : 'Finalizar compra'}
          </Button>
        </Card>
      </div>
    </div>
  );
};

export default CheckoutPage;
