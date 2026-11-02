import React, { createContext, useCallback, useContext, useState } from 'react';
import clsx from 'clsx';
import { designTokens } from '../ui/primitives';

interface ToastState {
  tipo: 'ok' | 'erro';
  texto: string;
}

interface ToastContextValue {
  mostrarAviso: (tipo: 'ok' | 'erro', texto: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [aviso, setAviso] = useState<ToastState | null>(null);

  const mostrarAviso = useCallback((tipo: 'ok' | 'erro', texto: string) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso(null), 4500);
  }, []);

  return (
    <ToastContext.Provider value={{ mostrarAviso }}>
      {children}
      {aviso && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            className={clsx(
              designTokens.surface.card,
              'px-4 py-3 text-sm font-medium shadow-md border-l-4',
              aviso.tipo === 'ok'
                ? 'border-l-brand-amber text-brand-navy'
                : 'border-l-red-600 bg-danger-bg text-danger-text'
            )}
          >
            {aviso.texto}
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast deve ser usado dentro de ToastProvider');
  }
  return ctx;
}
