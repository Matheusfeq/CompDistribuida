import { useMemo, useState } from 'react';
import { sharedQueries } from '../../../shared/api/sharedQueries';
import { useServerQuery } from '../../../shared/api/useQuery';
import {
  obterPrecoPorTipo,
  Produto,
  resolverPrecoAplicado,
  TIPO_VAREJO,
} from '../../../shared/model/catalog';
import { useCart } from '../../../shared/state/cart';
import { useSession } from '../../../shared/state/session';
import { useToast } from '../../../shared/state/toast';
import { checkoutApi } from '../api/checkoutApi';

type UseCheckoutOptions = {
  onIrParaConta: () => void;
  onPedidoCriado: () => void;
};

export function useCheckout({ onIrParaConta, onPedidoCriado }: UseCheckoutOptions) {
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

  return {
    totalUnidades,
    definirQuantidade,
    autenticado,
    enderecos: enderecos ?? [],
    enderecoSelecionado,
    definirEnderecoAtivo,
    fretePreview,
    estoquePorId,
    itensDetalhados,
    resumo,
    submetendo,
    finalizarCompra,
  };
}
