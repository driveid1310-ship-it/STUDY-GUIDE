import type { ApiErrorBody, HealthResponse, ProviderId, SolveRequest, SolveResponse } from './types';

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

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  picture: string | null;
  defaultProvider: ProviderId;
  settingsVersion: number;
  createdAt: string;
  lastLoginAt: string;
}

export interface AuthConfigResponse {
  googleConfigured: boolean;
  googleOAuthConfigured: boolean;
  googleClientId: string | null;
}

export interface AuthMeResponse {
  authenticated: boolean;
  user: AuthUser | null;
}

export interface SavedAccountItem extends AuthUser {
  active: boolean;
  expiresAt: string;
}

export interface AccountsListResponse {
  activeUserId: string | null;
  accounts: SavedAccountItem[];
}

export interface ProviderSettingsItem {
  id: ProviderId;
  label: string;
  defaultModel: string;
  supportsImages: boolean;
  connected: boolean;
  keyHint: string | null;
  status: 'connected' | 'invalid' | 'disconnected';
  lastTestedAt: string | null;
  updatedAt: string | null;
  serverFallbackAvailable: boolean;
  docsUrl: string;
  instructions: string;
}

export interface SettingsResponse {
  defaultProvider: ProviderId;
  settingsVersion: number;
  providers: ProviderSettingsItem[];
}

export interface KeyTestResponse {
  ok: boolean;
  provider: ProviderId;
  status: 'connected' | 'invalid';
  message: string;
  latencyMs: number;
  lastTestedAt: string;
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

async function apiFetch<T>(
  baseUrl: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const cleanBase = normalizeBaseUrl(baseUrl);
  if (!cleanBase) {
    throw new ApiClientError(
      'No backend API URL is configured. Set VITE_API_BASE_URL or enter your running backend URL in Settings.',
      0,
      'NO_BACKEND_URL'
    );
  }

  let response: Response;
  try {
    response = await fetch(`${cleanBase}${path}`, {
      ...init,
      credentials: 'include',
      cache: 'no-store',
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiClientError(
      `Could not reach backend at ${cleanBase}. Start the API server or check CORS settings.`,
      0,
      'NETWORK_ERROR'
    );
  }

  const body = (await response.json().catch(() => ({}))) as T & ApiErrorBody;
  if (!response.ok) {
    throw new ApiClientError(
      body.error?.message ?? `Request failed with HTTP ${response.status}.`,
      response.status,
      body.error?.code ?? 'REQUEST_FAILED'
    );
  }
  return body;
}

export function fetchBackendHealth(baseUrl: string, signal?: AbortSignal): Promise<HealthResponse> {
  return apiFetch<HealthResponse>(baseUrl, '/api/health', { method: 'GET', signal });
}

export function fetchAuthConfig(baseUrl: string): Promise<AuthConfigResponse> {
  return apiFetch<AuthConfigResponse>(baseUrl, '/api/auth/config', { method: 'GET' });
}

export function fetchAuthMe(baseUrl: string): Promise<AuthMeResponse> {
  return apiFetch<AuthMeResponse>(baseUrl, '/api/auth/me', { method: 'GET' });
}

export function postAuthRefresh(baseUrl: string): Promise<{ ok: boolean; expiresAt: string; user: AuthUser }> {
  return apiFetch(baseUrl, '/api/auth/refresh', { method: 'POST' });
}

export function postAuthLogout(baseUrl: string): Promise<{ ok: boolean; authenticated?: boolean; user?: AuthUser | null }> {
  return apiFetch(baseUrl, '/api/auth/logout', { method: 'POST' });
}

export function fetchSavedAccounts(baseUrl: string): Promise<AccountsListResponse> {
  return apiFetch<AccountsListResponse>(baseUrl, '/api/auth/accounts', { method: 'GET' });
}

export function switchActiveAccount(
  baseUrl: string,
  userId: string
): Promise<{ ok: boolean; authenticated: boolean; user: AuthUser }> {
  return apiFetch(baseUrl, '/api/auth/switch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
}

export function removeSavedDeviceAccount(
  baseUrl: string,
  userId: string
): Promise<{ ok: boolean; authenticated: boolean; user: AuthUser | null; accounts: SavedAccountItem[] }> {
  return apiFetch(baseUrl, '/api/auth/accounts/remove', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
}

export function fetchUserSettings(baseUrl: string): Promise<SettingsResponse> {
  return apiFetch<SettingsResponse>(baseUrl, '/api/settings', { method: 'GET' });
}

export function saveUserApiKey(
  baseUrl: string,
  provider: ProviderId,
  apiKey: string
): Promise<{
  ok: boolean;
  provider: ProviderId;
  connected: boolean;
  keyHint: string;
  status: 'connected' | 'invalid';
  updatedAt: string;
  settingsVersion: number;
}> {
  return apiFetch(baseUrl, `/api/settings/keys/${provider}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey }),
  });
}

export function removeUserApiKey(
  baseUrl: string,
  provider: ProviderId
): Promise<{ ok: boolean; provider: ProviderId; connected: boolean; settingsVersion: number }> {
  return apiFetch(baseUrl, `/api/settings/keys/${provider}`, {
    method: 'DELETE',
  });
}

export function testUserApiKey(
  baseUrl: string,
  provider: ProviderId
): Promise<KeyTestResponse> {
  return apiFetch<KeyTestResponse>(baseUrl, `/api/settings/keys/${provider}/test`, {
    method: 'POST',
  });
}

export function updateUserPreferences(
  baseUrl: string,
  defaultProvider: ProviderId,
  expectedVersion: number
): Promise<{ ok: boolean; defaultProvider: ProviderId; settingsVersion: number }> {
  return apiFetch(baseUrl, '/api/settings/preferences', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ defaultProvider, expectedVersion }),
  });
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
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (byokKey && byokKey.trim().length >= 8) {
    headers['X-Provider-Api-Key'] = byokKey.trim();
  }

  return apiFetch<SolveResponse>(baseUrl, '/api/solve', {
    method: 'POST',
    headers,
    body: JSON.stringify(request),
    signal,
  });
}
