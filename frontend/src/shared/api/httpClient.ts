import type { DadosCepBrasil } from '../model/account';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';
const TOKEN_STORAGE_KEY = 'dc_token';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const tokenStorage = {
  get: (): string | null => localStorage.getItem(TOKEN_STORAGE_KEY),
  set: (token: string): void => localStorage.setItem(TOKEN_STORAGE_KEY, token),
  clear: (): void => localStorage.removeItem(TOKEN_STORAGE_KEY),
};

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  authenticated?: boolean;
  retries?: number;
}

/**
 * Cliente HTTP único da aplicação: centraliza base URL, injeção de JWT,
 * serialização JSON, mapeamento de erros e retry leve para leituras idempotentes.
 */
export async function httpRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, authenticated = false, retries = 0, headers: customHeaders, ...rest } = options;

  // Upload (FormData): o navegador define o Content-Type multipart com o boundary sozinho
  const ehUpload = body instanceof FormData;
  const headers: Record<string, string> = {
    ...(ehUpload ? {} : { 'Content-Type': 'application/json' }),
    ...(customHeaders as Record<string, string>),
  };

  const token = tokenStorage.get();
  if (authenticated && token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const method = (rest.method || 'GET').toUpperCase();
  const maxAttempts = method === 'GET' ? Math.max(1, retries + 1) : 1;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(`${API_URL}${path}`, {
        ...rest,
        method,
        headers,
        body: ehUpload ? body : body !== undefined ? JSON.stringify(body) : undefined,
      });

      if (!response.ok) {
        let message = `Erro HTTP ${response.status}`;
        try {
          const payload = await response.json();
          message = payload.message || payload.error || message;
        } catch {
          // resposta sem corpo JSON
        }
        throw new ApiError(response.status, message);
      }

      if (response.status === 204) {
        return undefined as T;
      }
      return (await response.json()) as T;
    } catch (error) {
      lastError = error;
      if (error instanceof ApiError || attempt === maxAttempts) {
        throw error;
      }
      await new Promise((r) => setTimeout(r, 250 * attempt));
    }
  }

  throw lastError;
}

/**
 * Consulta gratuita de CEP brasileiro (ViaCEP com fallback automático na BrasilAPI).
 * Permanece centralizada em httpClient.ts para respeitar o isolamento de `fetch`.
 */
export async function consultarCepBrasil(cep: string): Promise<DadosCepBrasil | null> {
  const cepLimpo = cep.replace(/\D/g, '');
  if (cepLimpo.length !== 8) {
    return null;
  }

  try {
    const res = await fetch(`https://viacep.com.br/ws/${cepLimpo}/json/`);
    if (res.ok) {
      const data = (await res.json()) as {
        erro?: boolean;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };
      if (!data.erro && data.localidade && data.uf) {
        return {
          cep: cepLimpo,
          logradouro: data.logradouro || '',
          bairro: data.bairro || '',
          cidade: data.localidade,
          uf: data.uf.toUpperCase(),
        };
      }
    }
  } catch {
    // Tenta fallback na BrasilAPI
  }

  try {
    const res = await fetch(`https://brasilapi.com.br/api/cep/v1/${cepLimpo}`);
    if (res.ok) {
      const data = (await res.json()) as {
        street?: string;
        neighborhood?: string;
        city?: string;
        state?: string;
      };
      if (data.city && data.state) {
        return {
          cep: cepLimpo,
          logradouro: data.street || '',
          bairro: data.neighborhood || '',
          cidade: data.city,
          uf: data.state.toUpperCase(),
        };
      }
    }
  } catch {
    // Ignora falha de rede
  }

  return null;
}
