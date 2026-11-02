import React, { lazy, Suspense, useState } from 'react';
import clsx from 'clsx';
import { CartProvider } from '../shared/state/cart';
import { SessionProvider } from '../shared/state/session';
import { ToastProvider } from '../shared/state/toast';
import { Card, designTokens } from '../shared/ui/primitives';
import { AppHeader, AppRoute } from './AppHeader';

/**
 * Code-splitting por rota (lazy chunks independentes por feature).
 */
const CatalogPage = lazy(() => import('../features/catalog/components/CatalogPage'));
const CheckoutPage = lazy(() => import('../features/checkout/components/CheckoutPage'));
const OrdersPage = lazy(() => import('../features/orders/components/OrdersPage'));
const AccountPage = lazy(() => import('../features/account/components/AccountPage'));
const AdminPage = lazy(() => import('../features/admin/components/AdminPage'));

const AppShell: React.FC = () => {
  const [rota, setRota] = useState<AppRoute>('catalogo');
  const [busca, setBusca] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [modoConta, setModoConta] = useState<'login' | 'cadastro'>('login');

  const fallbackRota = (
    <Card className="py-12 text-center text-sm text-ink-muted">Carregando seção…</Card>
  );

  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader
        rotaAtiva={rota}
        buscaAtiva={busca}
        categoriaAtiva={categoriaId}
        onNavegar={setRota}
        onAbrirConta={(modo) => {
          setModoConta(modo);
          setRota('conta');
        }}
        onBuscar={(termo) => {
          setBusca(termo);
          setRota('catalogo');
        }}
        onSelecionarCategoria={(id) => {
          setCategoriaId(id);
          setRota('catalogo');
        }}
        onResetarVitrine={() => {
          setBusca('');
          setCategoriaId('');
          setRota('catalogo');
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
              onIrParaCarrinho={() => setRota('carrinho')}
            />
          )}

          {rota === 'carrinho' && (
            <CheckoutPage
              onIrParaCatalogo={() => setRota('catalogo')}
              onIrParaConta={() => {
                setModoConta('login');
                setRota('conta');
              }}
              onPedidoCriado={() => setRota('pedidos')}
            />
          )}

          {rota === 'pedidos' && (
            <OrdersPage
              onIrParaCatalogo={() => setRota('catalogo')}
              onIrParaConta={() => {
                setModoConta('login');
                setRota('conta');
              }}
            />
          )}

          {rota === 'conta' && (
            <AccountPage
              modoInicial={modoConta}
              onAutenticado={(destino) => setRota(destino)}
              onSessaoEncerrada={() => setRota('catalogo')}
            />
          )}

          {rota === 'admin' && <AdminPage />}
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
