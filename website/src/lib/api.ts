import type { ApiErrorBody, HealthResponse, SolveRequest, SolveResponse } from './types';

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

export async function fetchBackendHealth(
  baseUrl: string,
  signal?: AbortSignal
): Promise<HealthResponse> {
  const cleanBase = normalizeBaseUrl(baseUrl);
  if (!cleanBase) {
    throw new ApiClientError(
      'No backend API URL is configured. Set VITE_API_BASE_URL or enter your running backend URL in Workspace Settings.',
      0,
      'NO_BACKEND_URL'
    );
  }

  let response: Response;
  try {
    response = await fetch(`${cleanBase}/api/health`, {
      method: 'GET',
      cache: 'no-store',
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiClientError(
      `Could not reach backend at ${cleanBase}. Start the API server or check CORS and URL settings.`,
      0,
      'NETWORK_ERROR'
    );
  }

  if (!response.ok) {
    throw new ApiClientError(
      `Backend health check returned HTTP ${response.status}.`,
      response.status,
      'HEALTH_FAILED'
    );
  }

  return (await response.json()) as HealthResponse;
}

export interface SolveOptions {
  baseUrl: string;
  request: SolveRequest;
  byokKey?: string;
  signal?: AbortSignal;
}

export async function solveWithBackend({
  baseUrl,
  request,
  byokKey,
  signal,
}: SolveOptions): Promise<SolveResponse> {
  const cleanBase = normalizeBaseUrl(baseUrl);
  if (!cleanBase) {
    throw new ApiClientError(
      'No backend API URL is configured. Set VITE_API_BASE_URL or enter your backend URL in Workspace Settings.',
      0,
      'NO_BACKEND_URL'
    );
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (byokKey && byokKey.trim().length >= 8) {
    headers['X-Provider-Api-Key'] = byokKey.trim();
  }

  let response: Response;
  try {
    response = await fetch(`${cleanBase}/api/solve`, {
      method: 'POST',
      headers,
      body: JSON.stringify(request),
      cache: 'no-store',
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiClientError(
      `Failed to connect to ${cleanBase}/api/solve. Verify the backend is running and allows this origin via CORS.`,
      0,
      'NETWORK_ERROR'
    );
  }

  const body = (await response.json().catch(() => ({}))) as SolveResponse & ApiErrorBody;

  if (!response.ok) {
    throw new ApiClientError(
      body.error?.message ?? `Request failed with HTTP ${response.status}.`,
      response.status,
      body.error?.code ?? 'REQUEST_FAILED'
    );
  }

  return body;
}
