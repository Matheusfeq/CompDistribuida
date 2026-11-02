import { httpRequest } from '../../../shared/api/httpClient';
import { CriarPedidoInput, FreteRegiao } from '../model/checkoutTypes';

export const checkoutApi = {
  calcularFrete: (cep: string) =>
    httpRequest<FreteRegiao>(`/pedidos/frete?cep=${encodeURIComponent(cep)}`, { retries: 1 }),

  submeterPedido: (payload: CriarPedidoInput) =>
    httpRequest<{ id: string }>('/pedidos', {
      method: 'POST',
      body: payload,
      authenticated: true,
    }),
};
