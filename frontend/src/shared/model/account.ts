export interface Usuario {
  id: string;
  email: string;
  nome: string;
  papel: 'CLIENTE' | 'ADMIN';
}

export interface Endereco {
  id: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  uf: string;
}
