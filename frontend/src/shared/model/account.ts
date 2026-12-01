import type { components } from './contrato';

export type Usuario = components['schemas']['Usuario'];
export type AtualizarPerfilEntrada = components['schemas']['AtualizarPerfilEntrada'];
export type Endereco = components['schemas']['Endereco'];
export type EnderecoEntrada = components['schemas']['EnderecoEntrada'];
export type TokenDeAcesso = components['schemas']['TokenDeAcesso'];
export type DadosPessoais = components['schemas']['DadosPessoais'];
export type DadosCepBrasil = Pick<
  EnderecoEntrada,
  'cep' | 'logradouro' | 'bairro' | 'cidade' | 'uf'
>;
