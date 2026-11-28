import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const CART_STORAGE_KEY = 'dc_cart';

interface CartContextValue {
  itens: Record<string, number>;
  totalUnidades: number;
  definirQuantidade: (produtoId: string, quantidade: number, limiteEstoque?: number) => void;
  adicionarUm: (produtoId: string) => void;
  limparCarrinho: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

/**
 * Estado global de cliente para os IDs e quantidades selecionadas no carrinho (persistido em localStorage).
 */
export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [itens, setItens] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(itens));
  }, [itens]);

  const definirQuantidade = useCallback(
    (produtoId: string, quantidade: number, limiteEstoque?: number) => {
      setItens((atual) => {
        const copia = { ...atual };
        if (quantidade <= 0) {
          delete copia[produtoId];
        } else {
          const teto = limiteEstoque !== undefined ? Math.max(1, limiteEstoque) : quantidade;
          copia[produtoId] = Math.min(quantidade, teto);
        }
        return copia;
      });
    },
    []
  );

  const adicionarUm = useCallback((produtoId: string) => {
    setItens((atual) => ({
      ...atual,
      [produtoId]: (atual[produtoId] ?? 0) + 1,
    }));
  }, []);

  const limparCarrinho = useCallback(() => setItens({}), []);

  const totalUnidades = useMemo(
    () => Object.values(itens).reduce((acc, qtd) => acc + qtd, 0),
    [itens]
  );

  return (
    <CartContext.Provider
      value={{ itens, totalUnidades, definirQuantidade, adicionarUm, limparCarrinho }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart deve ser usado dentro de CartProvider');
  }
  return ctx;
}
