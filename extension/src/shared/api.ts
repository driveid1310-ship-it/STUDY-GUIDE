import { REQUEST_TIMEOUT_MS } from './constants';
import type {
  AllowedImageMimeType,
  HealthResponse,
  ProviderId,
  SolveResponse,
  StudyGuidePreferences,
  StudyMode,
} from './types';

export interface SolveInput {
  mode: StudyMode;
  question: string;
  image?: {
    mimeType: AllowedImageMimeType;
    data: string;
  };
  provider?: ProviderId;
}

export class ApiClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status?: number
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export async function checkBackendHealth(
  backendUrl: string,
  signal?: AbortSignal
): Promise<HealthResponse> {
  const url = `${backendUrl.replace(/\/+$/, '')}/api/health`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  const combinedSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;

  try {
    const res = await fetch(url, { method: 'GET', cache: 'no-store', signal: combinedSignal });
    if (!res.ok) {
      throw new ApiClientError('HEALTH_FAILED', `Backend returned HTTP ${res.status}`, res.status);
    }
    return (await res.json()) as HealthResponse;
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    throw new ApiClientError(
      'BACKEND_UNREACHABLE',
      'Cannot reach OCRYX backend. Make sure the server is running.'
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function solveQuestion(
  prefs: StudyGuidePreferences,
  input: SolveInput,
  externalSignal?: AbortSignal
): Promise<SolveResponse> {
  const url = `${prefs.backendUrl.replace(/\/+$/, '')}/api/solve`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const signal = externalSignal ? AbortSignal.any([externalSignal, controller.signal]) : controller.signal;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Client-Id': prefs.clientId,
  };
  if (prefs.authToken) {
    headers['Authorization'] = `Bearer ${prefs.authToken}`;
  } else if (prefs.byokKey) {
    headers['X-Provider-Api-Key'] = prefs.byokKey;
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      credentials: 'include',
      cache: 'no-store',
      signal,
      body: JSON.stringify({
        mode: input.mode,
        question: input.question,
        image: input.image,
        provider: input.provider ?? prefs.provider,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      error?: { code?: string; message?: string };
    } & Partial<SolveResponse>;

    if (!res.ok) {
      throw new ApiClientError(
        data.error?.code ?? 'REQUEST_FAILED',
        data.error?.message ?? `Request failed (HTTP ${res.status}).`,
        res.status
      );
    }

    return data as SolveResponse;
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiClientError('REQUEST_ABORTED', 'Request was cancelled or timed out.');
    }
    throw new ApiClientError(
      'NETWORK_ERROR',
      'Network error contacting the OCRYX backend.'
    );
  } finally {
    clearTimeout(timer);
  }
}

export interface ExtensionAuthUser {
  id: string;
  email: string;
  name: string;
  defaultProvider: ProviderId;
  settingsVersion: number;
}

export interface ExtensionSettingsResponse {
  defaultProvider: ProviderId;
  settingsVersion: number;
  providers: Array<{
    id: ProviderId;
    label: string;
    connected: boolean;
    keyHint: string | null;
    status: 'connected' | 'invalid' | 'disconnected';
  }>;
}

export async function fetchExtensionAuthMe(
  backendUrl: string,
  authToken?: string
): Promise<{ authenticated: boolean; user: ExtensionAuthUser | null }> {
  const headers: Record<string, string> = {};
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`${backendUrl.replace(/\/+$/, '')}/api/auth/me`, {
    method: 'GET',
    headers,
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) return { authenticated: false, user: null };
  return (await res.json()) as { authenticated: boolean; user: ExtensionAuthUser | null };
}

export async function fetchExtensionSyncedSettings(
  backendUrl: string,
  authToken?: string
): Promise<ExtensionSettingsResponse | null> {
  const headers: Record<string, string> = {};
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`${backendUrl.replace(/\/+$/, '')}/api/settings`, {
    method: 'GET',
    headers,
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) return null;
  return (await res.json()) as ExtensionSettingsResponse;
}

export async function logoutExtensionSession(
  backendUrl: string,
  authToken?: string
): Promise<void> {
  const headers: Record<string, string> = {};
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  await fetch(`${backendUrl.replace(/\/+$/, '')}/api/auth/logout`, {
    method: 'POST',
    headers,
    credentials: 'include',
    cache: 'no-store',
  }).catch(() => {});
}
