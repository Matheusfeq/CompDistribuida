export type StatusPedido = 'PENDENTE' | 'PAGO' | 'ENVIADO' | 'ENTREGUE' | 'CANCELADO';

export interface PedidoItem {
  id: string;
  produtoId: string;
  nomeProduto: string;
  imagemUrl?: string | null;
  quantidade: number;
  tipoPreco: number; // 1 = VAREJO, 2 = ATACADO
  precoUnitario: number;
}

export interface Pedido {
  id: string;
  usuarioId: string;
  status: StatusPedido;
  valor: number;
  freteValor: number;
  prazoEntregaDias: number;
  enderecoEntrega: Record<string, string>;
  codigoRastreio?: string;
  motivoCancelamento?: string;
  reembolsadoEm?: string;
  enviadoEm?: string;
  entregueEm?: string;
  criadoEm: string;
  itens: PedidoItem[];
}
