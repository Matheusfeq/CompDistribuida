import { consultarCepBrasil, httpRequest } from '../../../shared/api/httpClient';
import {
  AtualizarPerfilEntrada,
  DadosCepBrasil,
  Endereco,
  EnderecoEntrada,
  TokenDeAcesso,
  Usuario,
} from '../../../shared/model/account';

export type LoginResponse = TokenDeAcesso;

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

  cadastrarFornecedor: (nome: string, email: string, senha: string) =>
    httpRequest<Usuario>('/auth/cadastro/fornecedor', {
      method: 'POST',
      body: { nome, email, senha },
    }),

  atualizarPerfil: (payload: AtualizarPerfilEntrada) =>
    httpRequest<Usuario>('/usuarios/me', {
      method: 'PUT',
      body: payload,
      authenticated: true,
    }),

  criarEndereco: (endereco: EnderecoEntrada) =>
    httpRequest<Endereco>('/usuarios/me/enderecos', {
      method: 'POST',
      body: endereco,
      authenticated: true,
    }),

  atualizarEndereco: (id: string, endereco: EnderecoEntrada) =>
    httpRequest<Endereco>(`/usuarios/me/enderecos/${id}`, {
      method: 'PUT',
      body: endereco,
      authenticated: true,
    }),

  removerEndereco: (id: string) =>
    httpRequest<void>(`/usuarios/me/enderecos/${id}`, {
      method: 'DELETE',
      authenticated: true,
    }),

  consultarCep: (cep: string): Promise<DadosCepBrasil | null> => consultarCepBrasil(cep),
};
