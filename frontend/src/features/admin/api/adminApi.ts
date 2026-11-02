import { httpRequest } from '../../../shared/api/httpClient';
import { ItemEstoque, Produto } from '../../../shared/model/catalog';
import { Pedido } from '../../../shared/model/order';

export type SalvarProdutoInput = Omit<Produto, 'id'>;

export const adminApi = {
  criarProduto: (payload: SalvarProdutoInput) =>
    httpRequest<Produto>('/produtos', {
      method: 'POST',
      body: payload,
      authenticated: true,
    }),

  atualizarProduto: (id: string, payload: SalvarProdutoInput) =>
    httpRequest<Produto>(`/produtos/${id}`, {
      method: 'PUT',
      body: payload,
      authenticated: true,
    }),

  ajustarEstoque: (produtoId: string, disponivel: number) =>
    httpRequest<ItemEstoque>(`/estoque/${produtoId}`, {
      method: 'PUT',
      body: { disponivel },
      authenticated: true,
    }),

  listarTodosPedidos: () =>
    httpRequest<Pedido[]>('/admin/pedidos', {
      authenticated: true,
    }),

  registrarEnvio: (pedidoId: string, codigoRastreio: string) =>
    httpRequest<Pedido>(`/admin/pedidos/${pedidoId}/envio`, {
      method: 'POST',
      body: { codigoRastreio },
      authenticated: true,
    }),

  registrarEntrega: (pedidoId: string) =>
    httpRequest<Pedido>(`/admin/pedidos/${pedidoId}/entrega`, {
      method: 'POST',
      authenticated: true,
    }),

  consultarGatewayMock: () =>
    httpRequest<{ aprovar: boolean }>('/pagamentos/admin/mock', {
      authenticated: true,
    }),

  configurarGatewayMock: (aprovar: boolean) =>
    httpRequest<{ aprovar: boolean }>('/pagamentos/admin/mock', {
      method: 'POST',
      body: { aprovar },
      authenticated: true,
    }),
};
