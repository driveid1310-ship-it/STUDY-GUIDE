import type { AuthUser, ProviderId, SettingsResponse, StudyMode } from './types';

function cleanBase(url: string): string {
  return url.replace(/\/+$/, '');
}

function authHeaders(token: string | null): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

export async function fetchAuthMe(
  backendUrl: string,
  token: string | null
): Promise<{ authenticated: boolean; user?: AuthUser }> {
  const res = await fetch(`${cleanBase(backendUrl)}/api/auth/me`, {
    method: 'GET',
    headers: authHeaders(token),
  });
  if (res.status === 401) return { authenticated: false };
  if (!res.ok) throw new Error(`Auth check failed (${res.status}).`);
  return (await res.json()) as { authenticated: boolean; user?: AuthUser };
}

export async function fetchSettings(
  backendUrl: string,
  token: string | null
): Promise<SettingsResponse | null> {
  const res = await fetch(`${cleanBase(backendUrl)}/api/settings`, {
    method: 'GET',
    headers: authHeaders(token),
  });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`Settings fetch failed (${res.status}).`);
  return (await res.json()) as SettingsResponse;
}

export async function logoutSession(backendUrl: string, token: string | null): Promise<void> {
  await fetch(`${cleanBase(backendUrl)}/api/auth/logout`, {
    method: 'POST',
    headers: authHeaders(token),
  }).catch(() => {});
}

export interface SolveResult {
  answer: string;
  provider: ProviderId;
  mode: StudyMode;
  detectedType?: string;
}

export async function solveQuestion(
  backendUrl: string,
  token: string | null,
  payload: { question: string; mode: StudyMode; provider: ProviderId },
  signal?: AbortSignal
): Promise<SolveResult> {
  const res = await fetch(`${cleanBase(backendUrl)}/api/solve`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
    signal,
  });

  const body = (await res.json().catch(() => ({}))) as {
    answer?: string;
    provider?: ProviderId;
    mode?: StudyMode;
    detectedType?: string;
    error?: { code?: string; message?: string };
  };

  if (res.status === 401) {
    throw new Error('Session expired. Reconnect your OCRYX account in Settings.');
  }
  if (!res.ok || !body.answer) {
    throw new Error(body.error?.message || `Request failed (${res.status}).`);
  }
  return {
    answer: body.answer,
    provider: body.provider ?? payload.provider,
    mode: body.mode ?? payload.mode,
    detectedType: body.detectedType,
  };
}
