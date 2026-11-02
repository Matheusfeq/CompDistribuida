import { Endereco } from '../../../shared/model/account';

export interface FreteRegiao {
  digito: string;
  valor: number;
  prazoDias: number;
}

export interface CriarPedidoInput {
  enderecoEntrega: Omit<Endereco, 'id'>;
  itens: { produtoId: string; quantidade: number }[];
}
