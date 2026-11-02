import { httpRequest } from '../../../shared/api/httpClient';
import { Pedido } from '../../../shared/model/order';

export const ordersApi = {
  listarMeusPedidos: () =>
    httpRequest<Pedido[]>('/pedidos', {
      authenticated: true,
    }),
};
