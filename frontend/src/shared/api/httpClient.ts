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

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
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
        body: body !== undefined ? JSON.stringify(body) : undefined,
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
