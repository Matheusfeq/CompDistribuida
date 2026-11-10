import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { httpRequest, tokenStorage } from '../api/httpClient';
import { Endereco, Usuario } from '../model/account';
import { sharedQueries } from '../api/sharedQueries';

interface SessionContextValue {
  usuario: Usuario | null;
  autenticado: boolean;
  enderecoAtivo: Endereco | null;
  definirEnderecoAtivo: (endereco: Endereco | null) => void;
  atualizarUsuario: (usuario: Usuario) => void;
  iniciarSessao: (token: string) => Promise<Usuario | null>;
  encerrarSessao: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/**
 * Estado genuinamente global de cliente: sessão autenticada e endereço ativo no cabeçalho.
 */
export const SessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => tokenStorage.get());
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [enderecoAtivo, setEnderecoAtivo] = useState<Endereco | null>(null);

  const carregarSessao = useCallback(async (jwt: string): Promise<Usuario | null> => {
    tokenStorage.set(jwt);
    setToken(jwt);
    try {
      const [perfil, enderecos] = await Promise.all([
        httpRequest<Usuario>('/usuarios/me', { authenticated: true }),
        sharedQueries.listarEnderecosUsuario(),
      ]);
      setUsuario(perfil);
      setEnderecoAtivo((atual) => {
        if (atual && enderecos.some((e) => e.id === atual.id)) return atual;
        return enderecos[0] ?? null;
      });
      return perfil;
    } catch {
      tokenStorage.clear();
      setToken(null);
      setUsuario(null);
      setEnderecoAtivo(null);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    void carregarSessao(token);
  }, [token, carregarSessao]);

  const encerrarSessao = useCallback(() => {
    tokenStorage.clear();
    setToken(null);
    setUsuario(null);
    setEnderecoAtivo(null);
  }, []);

  return (
    <SessionContext.Provider
      value={{
        usuario,
        autenticado: Boolean(usuario && token),
        enderecoAtivo,
        definirEnderecoAtivo: setEnderecoAtivo,
        atualizarUsuario: setUsuario,
        iniciarSessao: carregarSessao,
        encerrarSessao,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
};

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession deve ser usado dentro de SessionProvider');
  }
  return ctx;
}
