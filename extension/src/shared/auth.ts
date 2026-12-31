import type { ExtensionAuthUser } from './api';

export interface ExtensionAuthConfig {
  googleConfigured: boolean;
  googleClientId: string | null;
}

export interface ExchangeResult {
  authenticated: boolean;
  isNewUser?: boolean;
  user: ExtensionAuthUser;
  sessionToken: string;
  expiresAt: string;
}

function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Builds a Google OAuth 2.0 implicit ID-token authorization URL suitable for
 * `chrome.identity.launchWebAuthFlow()` with the extension's redirect URI.
 */
export function buildGoogleAuthUrl(
  clientId: string,
  redirectUri: string,
  nonce: string
): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'id_token',
    scope: 'openid email profile',
    nonce,
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/**
 * Extracts `id_token` from the OAuth redirect fragment returned by `launchWebAuthFlow`.
 */
export function extractIdTokenFromRedirectUrl(redirectUrl: string): string | null {
  try {
    const url = new URL(redirectUrl);
    const hash = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash;
    const params = new URLSearchParams(hash);
    const token = params.get('id_token');
    return token && token.trim().length >= 20 ? token.trim() : null;
  } catch {
    return null;
  }
}

export async function fetchExtensionAuthConfig(backendUrl: string): Promise<ExtensionAuthConfig> {
  const res = await fetch(`${backendUrl.replace(/\/+$/, '')}/api/auth/config`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error('Could not read authentication configuration from OCRYX backend.');
  }
  return (await res.json()) as ExtensionAuthConfig;
}

export async function exchangeGoogleIdToken(
  backendUrl: string,
  idToken: string
): Promise<ExchangeResult> {
  const res = await fetch(`${backendUrl.replace(/\/+$/, '')}/api/auth/google/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify({ idToken, returnBearerToken: true }),
  });

  const body = (await res.json().catch(() => ({}))) as Partial<ExchangeResult> & {
    error?: { message?: string };
  };
  if (!res.ok || !body.sessionToken || !body.user) {
    throw new Error(body.error?.message ?? 'OCRYX backend could not verify Google sign-in.');
  }
  return body as ExchangeResult;
}

/**
 * Launches native Chrome Identity OAuth flow and exchanges the verified Google ID token
 * for an opaque revocable OCRYX backend session token (NEVER stores raw AI API keys).
 */
export async function signInWithGoogleNative(backendUrl: string): Promise<ExchangeResult> {
  if (typeof chrome === 'undefined' || !chrome.identity?.launchWebAuthFlow) {
    throw new Error('Chrome Identity API is unavailable in this context.');
  }

  const config = await fetchExtensionAuthConfig(backendUrl);
  if (!config.googleConfigured || !config.googleClientId) {
    throw new Error(
      'Google OAuth is not configured on the OCRYX backend yet (missing GOOGLE_CLIENT_ID).'
    );
  }

  const redirectUri = chrome.identity.getRedirectURL();
  const nonce = generateNonce();
  const authUrl = buildGoogleAuthUrl(config.googleClientId, redirectUri, nonce);

  const responseUrl = await new Promise<string>((resolve, reject) => {
    chrome.identity.launchWebAuthFlow(
      { url: authUrl, interactive: true },
      (callbackUrl?: string) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message || 'Google sign-in was cancelled.'));
          return;
        }
        if (!callbackUrl) {
          reject(new Error('Google sign-in did not return a redirect URL.'));
          return;
        }
        resolve(callbackUrl);
      }
    );
  });

  const idToken = extractIdTokenFromRedirectUrl(responseUrl);
  if (!idToken) {
    throw new Error('Google sign-in succeeded but did not return a valid identity token.');
  }

  return exchangeGoogleIdToken(backendUrl, idToken);
}
