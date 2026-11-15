import { httpRequest } from '../../../shared/api/httpClient';
import {
  Categoria,
  CategoriaEntrada,
  ItemEstoque,
  Produto,
  ProdutoEntrada,
  ResultadoImportacao,
} from '../../../shared/model/catalog';
import { Veiculo } from '../../../shared/model/logistics';
import { EstadoGatewayMock, ModoGateway, Pedido, Transacao } from '../../../shared/model/order';

export type SalvarProdutoInput = ProdutoEntrada;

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

  importarProdutos: (arquivo: File) => {
    const formulario = new FormData();
    formulario.append('arquivo', arquivo);
    return httpRequest<ResultadoImportacao>('/produtos/importacao', {
      method: 'POST',
      body: formulario,
      authenticated: true,
    });
  },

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
    httpRequest<EstadoGatewayMock>('/pagamentos/admin/mock', {
      authenticated: true,
    }),

  configurarGatewayMock: (modo: ModoGateway) =>
    httpRequest<EstadoGatewayMock>('/pagamentos/admin/mock', {
      method: 'POST',
      body: { modo },
      authenticated: true,
    }),

  listarVeiculos: () =>
    httpRequest<Veiculo[]>('/logistica/admin/veiculos', {
      authenticated: true,
    }),
};
