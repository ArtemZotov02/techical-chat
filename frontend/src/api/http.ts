import type { HttpErrorBody } from '@contracts';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  token?: string | null;
}

/** Thin fetch wrapper: JSON in/out, bearer token, and Nest error bodies turned into readable `ApiError`s. */
export async function apiRequest<T>(path: string, { method = 'GET', body, token }: RequestOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection.');
  }

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as HttpErrorBody | null;
    const message = Array.isArray(data?.message) ? data.message.join('\n') : (data?.message ?? response.statusText);
    throw new ApiError(response.status, message);
  }
  return (await response.json()) as T;
}
