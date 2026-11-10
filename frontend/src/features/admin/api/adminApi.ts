import { httpRequest } from '../../../shared/api/httpClient';
import {
  Categoria,
  CategoriaEntrada,
  ItemEstoque,
  Produto,
  ProdutoEntrada,
} from '../../../shared/model/catalog';
import type { components } from '../../../shared/model/contrato';
import { Pedido, Transacao } from '../../../shared/model/order';

export type SalvarProdutoInput = ProdutoEntrada;
type ConfiguracaoGatewayMock = components['schemas']['ConfiguracaoGatewayMock'];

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

  desativarProduto: (id: string) =>
    httpRequest<void>(`/produtos/${id}`, {
      method: 'DELETE',
      authenticated: true,
    }),

  criarCategoria: (payload: CategoriaEntrada) =>
    httpRequest<Categoria>('/categorias', {
      method: 'POST',
      body: payload,
      authenticated: true,
    }),

  removerCategoria: (id: string) =>
    httpRequest<void>(`/categorias/${id}`, {
      method: 'DELETE',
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

  listarTransacoes: () =>
    httpRequest<Transacao[]>('/pagamentos/admin/transacoes', {
      authenticated: true,
    }),

  consultarGatewayMock: () =>
    httpRequest<ConfiguracaoGatewayMock>('/pagamentos/admin/mock', {
      authenticated: true,
    }),

  configurarGatewayMock: (aprovar: boolean) =>
    httpRequest<ConfiguracaoGatewayMock>('/pagamentos/admin/mock', {
      method: 'POST',
      body: { aprovar },
      authenticated: true,
    }),
};
