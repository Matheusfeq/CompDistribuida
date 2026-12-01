import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { CartProvider } from '../shared/state/cart';
import { SessionProvider } from '../shared/state/session';
import { ToastProvider } from '../shared/state/toast';
import { Card, designTokens } from '../shared/ui/primitives';
import { AppHeader, AppRoute } from './AppHeader';

/**
 * Code-splitting por rota (lazy chunks independentes por feature).
 */
const CatalogPage = lazy(() => import('../features/catalog/pages/CatalogPage'));
const CheckoutPage = lazy(() => import('../features/checkout/pages/CheckoutPage'));
const OrdersPage = lazy(() => import('../features/orders/pages/OrdersPage'));
const AccountPage = lazy(() => import('../features/account/pages/AccountPage'));
const AdminPage = lazy(() => import('../features/admin/pages/AdminPage'));

type SecaoAdmin = 'dashboard' | 'itens' | 'pedidos' | 'pagamentos';

function interpretarPathname(pathname: string): { rota: AppRoute; secaoAdmin: SecaoAdmin } {
  const limpo = pathname.replace(/\/+$/, '') || '/';
  if (limpo === '/carrinho') return { rota: 'carrinho', secaoAdmin: 'dashboard' };
  if (limpo === '/pedidos') return { rota: 'pedidos', secaoAdmin: 'dashboard' };
  if (limpo === '/conta') return { rota: 'conta', secaoAdmin: 'dashboard' };
  // Links enviados por e-mail (confirmação de cadastro e redefinição de senha)
  if (limpo === '/confirmar-email' || limpo === '/redefinir-senha') {
    return { rota: 'conta', secaoAdmin: 'dashboard' };
  }
  if (limpo === '/admin/itens') return { rota: 'admin', secaoAdmin: 'itens' };
  if (limpo === '/admin/pedidos') return { rota: 'admin', secaoAdmin: 'pedidos' };
  if (limpo === '/admin/pagamentos') return { rota: 'admin', secaoAdmin: 'pagamentos' };
  if (limpo.startsWith('/admin')) return { rota: 'admin', secaoAdmin: 'dashboard' };
  return { rota: 'catalogo', secaoAdmin: 'dashboard' };
}

function construirPathname(rota: AppRoute, secaoAdmin: SecaoAdmin): string {
  if (rota === 'carrinho') return '/carrinho';
  if (rota === 'pedidos') return '/pedidos';
  if (rota === 'conta') return '/conta';
  if (rota === 'admin') {
    if (secaoAdmin === 'itens') return '/admin/itens';
    if (secaoAdmin === 'pedidos') return '/admin/pedidos';
    if (secaoAdmin === 'pagamentos') return '/admin/pagamentos';
    return '/admin';
  }
  return '/';
}

const AppShell: React.FC = () => {
  const inicial = interpretarPathname(window.location.pathname);
  const [rota, setRota] = useState<AppRoute>(inicial.rota);
  const [secaoAdmin, setSecaoAdmin] = useState<SecaoAdmin>(inicial.secaoAdmin);
  const [busca, setBusca] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [modoConta, setModoConta] = useState<'login' | 'cadastro'>('login');

  useEffect(() => {
    const aoVoltarHistorico = () => {
      const estado = interpretarPathname(window.location.pathname);
      setRota(estado.rota);
      setSecaoAdmin(estado.secaoAdmin);
    };
    window.addEventListener('popstate', aoVoltarHistorico);
    return () => window.removeEventListener('popstate', aoVoltarHistorico);
  }, []);

  const navegar = useCallback(
    (novaRota: AppRoute, novaSecaoAdmin: SecaoAdmin = secaoAdmin) => {
      setRota(novaRota);
      setSecaoAdmin(novaSecaoAdmin);
      const novoPath = construirPathname(novaRota, novaSecaoAdmin);
      if (window.location.pathname !== novoPath) {
        window.history.pushState({}, '', novoPath);
      }
    },
    [secaoAdmin]
  );

  const navegarAdmin = useCallback((novaSecao: SecaoAdmin) => {
    setRota('admin');
    setSecaoAdmin(novaSecao);
    const novoPath = construirPathname('admin', novaSecao);
    if (window.location.pathname !== novoPath) {
      window.history.pushState({}, '', novoPath);
    }
  }, []);

  const fallbackRota = (
    <Card className="py-12 text-center text-sm text-ink-muted">Carregando seção…</Card>
  );

  // Rota /admin/* usa layout de painel administrativo dedicado em vez da vitrine de venda
  if (rota === 'admin') {
    return (
      <Suspense fallback={<div className="p-8">{fallbackRota}</div>}>
        <AdminPage
          secaoAtiva={secaoAdmin}
          onNavegarSecao={navegarAdmin}
          onVoltarParaLoja={() => navegar('catalogo', 'dashboard')}
          onIrParaConta={() => {
            setModoConta('login');
            navegar('conta', 'dashboard');
          }}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader
        rotaAtiva={rota}
        buscaAtiva={busca}
        categoriaAtiva={categoriaId}
        onNavegar={(r) => navegar(r, r === 'admin' ? 'dashboard' : secaoAdmin)}
        onAbrirConta={(modo) => {
          setModoConta(modo);
          navegar('conta');
        }}
        onBuscar={(termo) => {
          setBusca(termo);
          navegar('catalogo');
        }}
        onSelecionarCategoria={(id) => {
          setCategoriaId(id);
          navegar('catalogo');
        }}
        onResetarVitrine={() => {
          setBusca('');
          setCategoriaId('');
          navegar('catalogo');
        }}
      />

      <main className={clsx(designTokens.layout.container, 'py-7 flex-1 w-full')}>
        <Suspense fallback={fallbackRota}>
          {rota === 'catalogo' && (
            <CatalogPage
              busca={busca}
              categoriaId={categoriaId}
              onLimparFiltros={() => {
                setBusca('');
                setCategoriaId('');
              }}
              onIrParaCarrinho={() => navegar('carrinho')}
            />
          )}

          {rota === 'carrinho' && (
            <CheckoutPage
              onIrParaCatalogo={() => navegar('catalogo')}
              onIrParaConta={() => {
                setModoConta('login');
                navegar('conta');
              }}
              onPedidoCriado={() => navegar('pedidos')}
            />
          )}

          {rota === 'pedidos' && (
            <OrdersPage
              onIrParaCatalogo={() => navegar('catalogo')}
              onIrParaConta={() => {
                setModoConta('login');
                navegar('conta');
              }}
            />
          )}

          {rota === 'conta' && (
            <AccountPage
              modoInicial={modoConta}
              onAutenticado={(destino) => navegar(destino)}
              onSessaoEncerrada={() => navegar('catalogo')}
            />
          )}
        </Suspense>
      </main>
    </div>
  );
};

export const App: React.FC = () => (
  <ToastProvider>
    <SessionProvider>
      <CartProvider>
        <AppShell />
      </CartProvider>
    </SessionProvider>
  </ToastProvider>
);
