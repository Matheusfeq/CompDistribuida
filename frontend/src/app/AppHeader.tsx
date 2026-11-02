import React, { useEffect, useState } from 'react';
import clsx from 'clsx';
import { sharedQueries } from '../shared/api/sharedQueries';
import { useServerQuery } from '../shared/api/useQuery';
import { useCart } from '../shared/state/cart';
import { useSession } from '../shared/state/session';
import { designTokens } from '../shared/ui/primitives';

export type AppRoute = 'catalogo' | 'carrinho' | 'pedidos' | 'conta' | 'admin';

interface AppHeaderProps {
  rotaAtiva: AppRoute;
  buscaAtiva: string;
  categoriaAtiva: string;
  onNavegar: (rota: AppRoute) => void;
  onAbrirConta: (modo: 'login' | 'cadastro') => void;
  onBuscar: (termo: string) => void;
  onSelecionarCategoria: (categoriaId: string) => void;
  onResetarVitrine: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  rotaAtiva,
  buscaAtiva,
  categoriaAtiva,
  onNavegar,
  onAbrirConta,
  onBuscar,
  onSelecionarCategoria,
  onResetarVitrine,
}) => {
  const { usuario, enderecoAtivo } = useSession();
  const { totalUnidades } = useCart();
  const [buscaInput, setBuscaInput] = useState(buscaAtiva);

  useEffect(() => {
    setBuscaInput(buscaAtiva);
  }, [buscaAtiva]);

  const { data: categorias } = useServerQuery('header:categorias', () =>
    sharedQueries.listarCategorias()
  );

  const submeterBusca = (e: React.FormEvent) => {
    e.preventDefault();
    onBuscar(buscaInput);
  };

  return (
    <header className={designTokens.header.bar}>
      <div className={clsx(designTokens.layout.container, 'pt-3 pb-2.5 space-y-2.5')}>
        <div className="flex items-center gap-4 sm:gap-8">
          <button
            type="button"
            onClick={onResetarVitrine}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer text-left"
          >
            <div className="w-9 h-9 rounded-md bg-brand-amber text-brand-black font-bold text-sm flex items-center justify-center">
              DC
            </div>
            <span className="font-bold text-lg sm:text-xl tracking-tight text-white">
              Distri<span className="text-brand-amber">Commerce</span>
            </span>
          </button>

          <form onSubmit={submeterBusca} className="flex-1 max-w-2xl relative flex items-center">
            <input
              type="text"
              placeholder="Buscar produtos no catálogo…"
              value={buscaInput}
              onChange={(e) => setBuscaInput(e.target.value)}
              className={clsx(designTokens.header.searchBox, 'pr-12')}
            />
            <button
              type="submit"
              aria-label="Buscar"
              className="absolute right-1 top-1 bottom-1 px-3 rounded-sm bg-brand-amber text-brand-black hover:bg-brand-amber-hover transition-colors cursor-pointer flex items-center justify-center"
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" strokeLinecap="round" />
              </svg>
            </button>
          </form>

          <div className="hidden lg:block text-xs font-medium text-white/75 shrink-0">
            Varejo &amp; Atacado
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/10">
          <div className="flex items-center gap-5 flex-wrap">
            <button
              type="button"
              onClick={() => onNavegar('conta')}
              className="flex items-center gap-1.5 text-left hover:bg-white/10 px-2 py-1 rounded-sm cursor-pointer transition-colors"
            >
              <svg
                className="w-4 h-4 text-brand-amber shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M12 21s-6-5.33-6-11a6 6 0 1 1 12 0c0 5.67-6 11-6 11Z" />
                <circle cx="12" cy="10" r="2.2" />
              </svg>
              <div className="leading-tight">
                <span className="block text-[10px] text-white/65">Enviar para</span>
                <span className="block text-xs font-medium text-white">
                  {enderecoAtivo
                    ? `${enderecoAtivo.cidade} • ${enderecoAtivo.cep}`
                    : 'Informe seu CEP'}
                </span>
              </div>
            </button>

            <nav className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => onSelecionarCategoria('')}
                className={clsx(
                  designTokens.header.navLink,
                  rotaAtiva === 'catalogo' && !categoriaAtiva && designTokens.header.navLinkActive
                )}
              >
                Todos
              </button>
              {(categorias ?? []).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelecionarCategoria(c.id)}
                  className={clsx(
                    designTokens.header.navLink,
                    rotaAtiva === 'catalogo' &&
                      categoriaAtiva === c.id &&
                      designTokens.header.navLinkActive
                  )}
                >
                  {c.nome}
                </button>
              ))}
            </nav>
          </div>

          <nav className="flex items-center gap-4">
            {!usuario ? (
              <>
                <button
                  type="button"
                  onClick={() => onAbrirConta('cadastro')}
                  className={designTokens.header.navLink}
                >
                  Criar conta
                </button>
                <button
                  type="button"
                  onClick={() => onAbrirConta('login')}
                  className={clsx(
                    designTokens.header.navLink,
                    rotaAtiva === 'conta' && designTokens.header.navLinkActive
                  )}
                >
                  Entrar
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onNavegar('conta')}
                className={clsx(
                  designTokens.header.navLink,
                  rotaAtiva === 'conta' && designTokens.header.navLinkActive
                )}
              >
                Olá, {usuario.nome.split(' ')[0]}
              </button>
            )}

            {usuario && (
              <button
                type="button"
                onClick={() => onNavegar('pedidos')}
                className={clsx(
                  designTokens.header.navLink,
                  rotaAtiva === 'pedidos' && designTokens.header.navLinkActive
                )}
              >
                Compras
              </button>
            )}

            {usuario?.papel === 'ADMIN' && (
              <button
                type="button"
                onClick={() => onNavegar('admin')}
                className={clsx(
                  designTokens.header.navLink,
                  rotaAtiva === 'admin' && designTokens.header.navLinkActive
                )}
              >
                Admin
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavegar('carrinho')}
              aria-label="Carrinho de compras"
              className="relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/15 transition-colors cursor-pointer"
            >
              <svg
                className="w-5 h-5 text-white"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <circle cx="9" cy="20" r="1.5" />
                <circle cx="18" cy="20" r="1.5" />
                <path
                  d="M2.5 3h2.5l2.2 11.2a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L21.5 7H6.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {totalUnidades > 0 && (
                <span className="min-w-5 h-5 px-1 rounded-full bg-brand-amber text-brand-black text-xs font-bold flex items-center justify-center">
                  {totalUnidades}
                </span>
              )}
            </button>
          </nav>
        </div>
      </div>
    </header>
  );
};
