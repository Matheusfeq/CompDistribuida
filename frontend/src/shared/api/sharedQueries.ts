import { httpRequest } from './httpClient';
import { Categoria, ItemEstoque, PaginaDeProdutos } from '../model/catalog';
import { Endereco } from '../model/account';

/**
 * Leituras transversais consumidas por mais de uma feature (ex.: vitrine, checkout e admin),
 * evitando acoplamento direto entre pastas de features.
 */
export const sharedQueries = {
  listarCategorias: () => httpRequest<Categoria[]>('/categorias', { retries: 1 }),

  listarProdutos: (busca = '', categoriaId = '') => {
    const params = new URLSearchParams({ size: '50', sort: 'nome,asc' });
    if (busca.trim()) params.set('busca', busca.trim());
    if (categoriaId) params.set('categoriaId', categoriaId);
    return httpRequest<PaginaDeProdutos>(`/produtos?${params.toString()}`, { retries: 1 });
  },

  listarEstoque: () => httpRequest<ItemEstoque[]>('/estoque', { retries: 1 }),

  listarEnderecosUsuario: () =>
    httpRequest<Endereco[]>('/usuarios/me/enderecos', { authenticated: true }),
};
