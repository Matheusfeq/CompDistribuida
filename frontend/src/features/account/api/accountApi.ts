import { httpRequest } from '../../../shared/api/httpClient';
import { Endereco, Usuario } from '../../../shared/model/account';

export interface LoginResponse {
  token: string;
  expiraEmMinutos: number;
}

export const accountApi = {
  login: (email: string, senha: string) =>
    httpRequest<LoginResponse>('/auth/login', {
      method: 'POST',
      body: { email, senha },
    }),

  cadastrar: (nome: string, email: string, senha: string) =>
    httpRequest<Usuario>('/auth/cadastro', {
      method: 'POST',
      body: { nome, email, senha },
    }),

  criarEndereco: (endereco: Omit<Endereco, 'id'>) =>
    httpRequest<Endereco>('/usuarios/me/enderecos', {
      method: 'POST',
      body: endereco,
      authenticated: true,
    }),

  removerEndereco: (id: string) =>
    httpRequest<void>(`/usuarios/me/enderecos/${id}`, {
      method: 'DELETE',
      authenticated: true,
    }),
};
