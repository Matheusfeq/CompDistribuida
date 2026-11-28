import type { components } from '../../../shared/model/contrato';
import type { StatusPedido, StatusTransacao } from '../../../shared/model/order';

export type PaginaDePedidos = components['schemas']['PaginaDePedidos'];
export type PaginaDeTransacoes = components['schemas']['PaginaDeTransacoes'];
export type ResumoPedidos = components['schemas']['ResumoPedidos'];

/** Página e tamanho que o backend aceita (size máx. 100). */
export const TAMANHO_PAGINA_ADMIN = 20;

export type FiltroPedidosAdmin = {
  page: number;
  size: number;
  status?: StatusPedido;
  busca?: string;
};

export type FiltroTransacoesAdmin = {
  page: number;
  size: number;
  status?: StatusTransacao;
};

/** Estado de paginação exposto à página: posição atual e navegação. */
export type Paginacao = {
  pagina: number;
  totalPaginas: number;
  totalElementos: number;
  irPara: (pagina: number) => void;
};
