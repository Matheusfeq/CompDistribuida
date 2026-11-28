import { httpRequest } from '../../../shared/api/httpClient';
import { Rastreio } from '../../../shared/model/logistics';
import { Pedido } from '../../../shared/model/order';

export const ordersApi = {
  listarMeusPedidos: () =>
    httpRequest<Pedido[]>('/pedidos', {
      authenticated: true,
    }),

  rastrearEntrega: (pedidoId: string) =>
    httpRequest<Rastreio>(`/logistica/entregas/${pedidoId}`, {
      authenticated: true,
    }),
};
