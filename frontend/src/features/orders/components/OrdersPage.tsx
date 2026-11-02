import React, { useMemo } from 'react';
import { sharedQueries } from '../../../shared/api/sharedQueries';
import { useServerQuery } from '../../../shared/api/useQuery';
import { formatarMoeda, TIPO_ATACADO } from '../../../shared/model/catalog';
import { useSession } from '../../../shared/state/session';
import {
  Badge,
  Button,
  Card,
  ProductImage,
  statusPedidoInfo,
} from '../../../shared/ui/primitives';
import { ordersApi } from '../api/ordersApi';

interface OrdersPageProps {
  onIrParaCatalogo: () => void;
  onIrParaConta: () => void;
}

export const OrdersPage: React.FC<OrdersPageProps> = ({
  onIrParaCatalogo,
  onIrParaConta,
}) => {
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

  if (!autenticado) {
    return (
      <Card className="max-w-md mx-auto text-center py-10 space-y-3">
        <p className="text-sm text-ink-secondary">
          Entre na sua conta para acompanhar suas compras.
        </p>
        <Button variant="primary" onClick={onIrParaConta}>
          Entrar na conta
        </Button>
      </Card>
    );
  }

  if (loading && !pedidos) {
    return (
      <Card className="max-w-4xl mx-auto py-12 text-center text-sm text-ink-muted">
        Carregando histórico de compras…
      </Card>
    );
  }

  const listaPedidos = pedidos ?? [];

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-brand-black">Minhas compras</h2>
        {listaPedidos.some((p) => p.status === 'PENDENTE') && (
          <span className="text-xs font-medium text-brand-navy">
            Atualizando processamento em tempo real…
          </span>
        )}
      </div>

      {listaPedidos.length === 0 ? (
        <Card className="text-center py-10 space-y-3">
          <p className="text-sm text-ink-muted">Você ainda não realizou nenhuma compra.</p>
          <Button variant="primary" onClick={onIrParaCatalogo}>
            Ir para o catálogo
          </Button>
        </Card>
      ) : (
        listaPedidos.map((pedido) => {
          const st = statusPedidoInfo(pedido.status);
          return (
            <Card key={pedido.id} className="p-0 overflow-hidden">
              <div className="px-5 py-3 bg-bg-muted border-b border-border-subtle flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
                <span>
                  {new Date(pedido.criadoEm).toLocaleDateString('pt-BR', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
                <span className="font-semibold text-brand-black">
                  Total: {formatarMoeda(pedido.valor)}
                </span>
              </div>

              <div className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant={st.variant}>{st.label}</Badge>
                  {pedido.codigoRastreio && (
                    <span className="text-xs text-ink-secondary">
                      Rastreio: <strong>{pedido.codigoRastreio}</strong>
                    </span>
                  )}
                </div>

                {pedido.motivoCancelamento && (
                  <p className="text-xs text-danger-text">
                    Não foi possível concluir a compra (
                    {pedido.motivoCancelamento.toLowerCase().replace(/_/g, ' ')}).
                    {pedido.reembolsadoEm && ' Estorno realizado.'}
                  </p>
                )}

                <div className="divide-y divide-border-subtle">
                  {pedido.itens.map((item) => {
                    const imgUrl = item.imagemUrl || imagensCatalogo[item.produtoId];
                    return (
                      <div
                        key={item.id}
                        className="py-2.5 flex items-center justify-between gap-4 text-sm"
                      >
                        <div className="flex items-center gap-3">
                          <ProductImage
                            src={imgUrl}
                            alt={item.nomeProduto}
                            className="w-12 h-12 rounded-md border border-border-subtle shrink-0"
                          />
                          <div>
                            <p className="font-medium text-brand-black">{item.nomeProduto}</p>
                            <p className="text-xs text-ink-muted">
                              {item.quantidade} un. × {formatarMoeda(item.precoUnitario)}
                              {item.tipoPreco === TIPO_ATACADO && (
                                <span className="ml-2 text-brand-navy font-semibold">
                                  • Preço de atacado
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                        <span className="font-semibold text-sm">
                          {formatarMoeda(item.quantidade * item.precoUnitario)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </Card>
          );
        })
      )}
    </div>
  );
};

export default OrdersPage;
