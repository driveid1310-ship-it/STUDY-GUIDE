import { z } from 'zod';
import type { D1DatabaseLike } from '../db/d1.js';
import type { OcryxRepository, UserRecord } from '../db/repository.js';
import { logger } from '../logger.js';
import { createSolveRequestSchema, normalizeImageData } from '../middleware/validate.js';
import { MODE_SYSTEM_PROMPTS, buildUserPrompt, extractDetectedType } from '../prompts.js';
import { type ProviderRegistry, createProviderRegistry } from '../providers/index.js';
import { ProviderError } from '../providers/types.js';
import type { ProviderId, ProviderStatus, SolveResponse } from '../types.js';
import { WorkerUsageLimiter } from './rateLimit.js';
import {
  decryptSecretWithFallbackWeb,
  encryptSecretWeb,
  generateOpaqueTokenWeb,
  maskApiKeyWeb,
  parseMasterKeyBytes,
  safeEqualWeb,
  sha256Base64Url,
} from './webCrypto.js';

export const SESSION_COOKIE_NAME = 'ocryx_session';
export const ACCOUNTS_COOKIE_NAME = 'ocryx_accounts';
export const OAUTH_STATE_COOKIE = 'ocryx_oauth_state';
export const OAUTH_VERIFIER_COOKIE = 'ocryx_oauth_verifier';
export const MAX_SAVED_ACCOUNTS = 5;

export interface WorkerEnv {
  DB: D1DatabaseLike;
  NODE_ENV?: string;
  FRONTEND_URL?: string;
  CORS_ORIGINS?: string;
  COOKIE_SAME_SITE?: string;
  ENCRYPTION_MASTER_KEY?: string;
  ENCRYPTION_PREVIOUS_KEYS?: string;
  SESSION_TTL_DAYS?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
  DEFAULT_PROVIDER?: string;
  ALLOW_BYOK?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_MODEL?: string;
  AI_REQUEST_TIMEOUT_MS?: string;
  AI_MAX_OUTPUT_TOKENS?: string;
  RATE_LIMIT_WINDOW_MS?: string;
  RATE_LIMIT_MAX_REQUESTS?: string;
  DAILY_REQUEST_QUOTA?: string;
  MAX_QUESTION_CHARS?: string;
  MAX_IMAGE_BYTES?: string;
}

export interface WorkerConfig {
  nodeEnv: string;
  corsOrigins: string[];
  cookieSameSite: 'Lax' | 'None';
  defaultProvider: ProviderId;
  aiRequestTimeoutMs: number;
  aiMaxOutputTokens: number;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  dailyRequestQuota: number;
  maxQuestionChars: number;
  maxImageBytes: number;
  allowByok: boolean;
  encryptionMasterKey: Uint8Array;
  previousEncryptionKeys: Uint8Array[];
  sessionTtlMs: number;
  frontendUrl: string;
  google: {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
  };
  providers: {
    gemini: { apiKey: string; defaultModel: string };
    anthropic: { apiKey: string; defaultModel: string };
    openai: { apiKey: string; defaultModel: string };
  };
}

export interface VerifiedGoogleIdentity {
  googleSub: string;
  email: string;
  name: string;
  picture?: string | null;
}

export type WorkerGoogleTokenVerifier = (
  idToken: string,
  expectedClientId: string
) => Promise<VerifiedGoogleIdentity>;

export interface HandleWorkerOptions {
  env: WorkerEnv;
  repo: OcryxRepository;
  registry?: ProviderRegistry;
  limiter?: WorkerUsageLimiter;
  googleVerifier?: WorkerGoogleTokenVerifier;
}

const PROVIDER_META: Record<ProviderId, { docsUrl: string; instructions: string }> = {
  gemini: {
    docsUrl: 'https://aistudio.google.com/app/apikey',
    instructions: 'Open Google AI Studio, click Create API key, copy the key, and paste it below.',
  },
  openai: {
    docsUrl: 'https://platform.openai.com/api-keys',
    instructions: 'Open OpenAI API Keys, create a new secret key, copy it once, and paste it below.',
  },
  anthropic: {
    docsUrl: 'https://console.anthropic.com/settings/keys',
    instructions: 'Open Anthropic Console Keys, click Create Key, copy it, and paste it below.',
  },
};

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const idTokenSchema = z.object({
  idToken: z.string().min(20, 'Valid Google ID token is required.'),
  returnBearerToken: z.boolean().optional(),
});

const accountUserIdSchema = z.object({
  userId: z.string().min(1, 'userId is required.'),
});

const providerParamSchema = z.enum(['gemini', 'openai', 'anthropic']);

const saveKeySchema = z.object({
  apiKey: z
    .string()
    .trim()
    .min(12, 'API key appears too short.')
    .max(256, 'API key exceeds maximum allowed length.')
    .refine((v) => !/\s/.test(v), 'API key must not contain spaces.'),
});

const preferencesSchema = z.object({
  defaultProvider: z.enum(['gemini', 'openai', 'anthropic']),
  expectedVersion: z.number().int().min(1).optional(),
});

function parseIntSetting(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

function parseProviderSetting(raw: string | undefined): ProviderId {
  if (raw === 'gemini' || raw === 'anthropic' || raw === 'openai') return raw;
  return 'gemini';
}

export function parseWorkerConfig(env: WorkerEnv): WorkerConfig {
  const nodeEnv = env.NODE_ENV?.trim() || 'production';
  const rawKey = env.ENCRYPTION_MASTER_KEY?.trim();
  if (!rawKey) {
    throw new Error(
      'ENCRYPTION_MASTER_KEY is required (32-byte key encoded as 64 hex chars or base64).'
    );
  }
  const encryptionMasterKey = parseMasterKeyBytes(rawKey);
  const previousEncryptionKeys = (env.ENCRYPTION_PREVIOUS_KEYS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((k) => parseMasterKeyBytes(k));

  const corsRaw =
    env.CORS_ORIGINS ??
    'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173';
  const corsOrigins = corsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const isProd = nodeEnv === 'production';
  const sameSiteEnv = env.COOKIE_SAME_SITE?.trim().toLowerCase();
  const cookieSameSite: 'Lax' | 'None' = sameSiteEnv === 'none' && isProd ? 'None' : 'Lax';

  const frontendUrl = (env.FRONTEND_URL?.trim() || 'http://localhost:5173').replace(/\/+$/, '');
  const googleRedirectUri =
    env.GOOGLE_REDIRECT_URI?.trim() || 'http://localhost:8787/api/auth/google/callback';

  return {
    nodeEnv,
    corsOrigins,
    cookieSameSite,
    defaultProvider: parseProviderSetting(env.DEFAULT_PROVIDER),
    aiRequestTimeoutMs: parseIntSetting(env.AI_REQUEST_TIMEOUT_MS, 30000, 1000, 120000),
    aiMaxOutputTokens: parseIntSetting(env.AI_MAX_OUTPUT_TOKENS, 1200, 64, 8192),
    rateLimitWindowMs: parseIntSetting(env.RATE_LIMIT_WINDOW_MS, 60000, 1000, 3600000),
    rateLimitMaxRequests: parseIntSetting(env.RATE_LIMIT_MAX_REQUESTS, 20, 1, 1000),
    dailyRequestQuota: parseIntSetting(env.DAILY_REQUEST_QUOTA, 200, 1, 100000),
    maxQuestionChars: parseIntSetting(env.MAX_QUESTION_CHARS, 12000, 100, 50000),
    maxImageBytes: parseIntSetting(env.MAX_IMAGE_BYTES, 4 * 1024 * 1024, 1024, 10 * 1024 * 1024),
    allowByok: (env.ALLOW_BYOK ?? 'true').toLowerCase() !== 'false',
    encryptionMasterKey,
    previousEncryptionKeys,
    sessionTtlMs: parseIntSetting(env.SESSION_TTL_DAYS, 14, 1, 90) * 24 * 60 * 60 * 1000,
    frontendUrl,
    google: {
      clientId: env.GOOGLE_CLIENT_ID?.trim() ?? '',
      clientSecret: env.GOOGLE_CLIENT_SECRET?.trim() ?? '',
      redirectUri: googleRedirectUri,
    },
    providers: {
      gemini: {
        apiKey: env.GEMINI_API_KEY?.trim() ?? '',
        defaultModel: env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
      },
      anthropic: {
        apiKey: env.ANTHROPIC_API_KEY?.trim() ?? '',
        defaultModel: env.ANTHROPIC_MODEL?.trim() || 'claude-sonnet-4-6',
      },
      openai: {
        apiKey: env.OPENAI_API_KEY?.trim() ?? '',
        defaultModel: env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
      },
    },
  };
}

export async function verifyGoogleIdTokenWeb(
  idToken: string,
  expectedClientId: string
): Promise<VerifiedGoogleIdentity> {
  const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
  const res = await fetch(url, { method: 'GET' });
  if (!res.ok) throw new Error('Google ID token verification failed.');
  const data = (await res.json()) as {
    sub?: string;
    aud?: string;
    email?: string;
    email_verified?: string | boolean;
    name?: string;
    picture?: string;
  };
  if (!data.sub || !data.email) {
    throw new Error('Google ID token missing required identity fields.');
  }
  if (expectedClientId && data.aud !== expectedClientId) {
    throw new Error('Google ID token audience mismatch.');
  }
  if (data.email_verified !== true && data.email_verified !== 'true') {
    throw new Error('Google account email is not verified.');
  }
  return {
    googleSub: data.sub,
    email: data.email,
    name: data.name?.trim() || data.email.split('@')[0] || 'OCRYX User',
    picture: data.picture ?? null,
  };
}

function isAllowedOrigin(origin: string, allowSet: Set<string>, nodeEnv: string): boolean {
  if (allowSet.has(origin)) return true;
  if (/^chrome-extension:\/\/[a-p]{32}$/.test(origin)) return true;
  if (nodeEnv !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    return true;
  }
  return false;
}

function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function extractSessionToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.length >= 16) return token;
  }
  const cookieToken = parseCookies(request.headers.get('cookie'))[SESSION_COOKIE_NAME];
  return cookieToken && cookieToken.length >= 16 ? cookieToken : null;
}

function extractAccountTokens(request: Request): string[] {
  const cookies = parseCookies(request.headers.get('cookie'));
  const raw = cookies[ACCOUNTS_COOKIE_NAME] ?? '';
  const list = raw
    .split(',')
    .map((t) => t.trim())
    .filter((t) => t.length >= 16);
  const active = extractSessionToken(request);
  if (active && !list.includes(active)) list.unshift(active);
  return Array.from(new Set(list)).slice(0, MAX_SAVED_ACCOUNTS);
}

function formatCookie(
  name: string,
  value: string,
  options: { path: string; maxAge: number; sameSite: 'Lax' | 'None'; secure: boolean }
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path}`,
    `Max-Age=${options.maxAge}`,
    'HttpOnly',
    `SameSite=${options.sameSite}`,
  ];
  if (options.secure) parts.push('Secure');
  return parts.join('; ');
}

function serializeUser(user: UserRecord) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    picture: user.picture,
    defaultProvider: user.defaultProvider,
    settingsVersion: user.settingsVersion,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

function getStatuses(registry: ProviderRegistry, config: WorkerConfig): ProviderStatus[] {
  return (['gemini', 'anthropic', 'openai'] as const).map((id) => ({
    id,
    label: registry[id].label,
    configured: config.providers[id].apiKey.length > 0,
    defaultModel: config.providers[id].defaultModel,
    supportsImages: registry[id].supportsImages,
  }));
}

function applyBaseHeaders(headers: Headers, isApi: boolean, corsHeaders: Record<string, string>): void {
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (isApi) {
    headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    headers.set('Pragma', 'no-cache');
  }
  for (const [k, v] of Object.entries(corsHeaders)) {
    headers.set(k, v);
  }
}

function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>,
  setCookies: string[] = [],
  extraHeaders: Record<string, string> = {}
): Response {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  applyBaseHeaders(headers, true, corsHeaders);
  for (const [k, v] of Object.entries(extraHeaders)) headers.set(k, v);
  for (const c of setCookies) headers.append('Set-Cookie', c);
  return new Response(JSON.stringify(body), { status, headers });
}

function redirectResponse(
  location: string,
  corsHeaders: Record<string, string>,
  setCookies: string[] = []
): Response {
  const headers = new Headers({ Location: location });
  applyBaseHeaders(headers, true, corsHeaders);
  for (const c of setCookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}

async function readJsonBody(
  request: Request,
  maxBytes: number
): Promise<{ ok: true; data: unknown } | { ok: false; code: 'INVALID_JSON' | 'PAYLOAD_TOO_LARGE'; status: 400 | 413; message: string }> {
  const contentLength = request.headers.get('content-length');
  if (contentLength) {
    const parsedLen = Number.parseInt(contentLength, 10);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return {
        ok: false,
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds the maximum allowed size.',
      };
    }
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > maxBytes) {
    return {
      ok: false,
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request payload exceeds the maximum allowed size.',
    };
  }
  if (!raw.trim()) {
    return { ok: true, data: {} };
  }
  try {
    return { ok: true, data: JSON.parse(raw) as unknown };
  } catch {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_JSON',
      message: 'Malformed JSON request body.',
    };
  }
}

async function resolveSavedAccounts(request: Request, repo: OcryxRepository) {
  const tokens = extractAccountTokens(request);
  const byUserId = new Map<string, { token: string; user: UserRecord; expiresAt: string }>();
  for (const tok of tokens) {
    const sess = await repo.getSessionWithUser(tok);
    if (!sess) continue;
    if (!byUserId.has(sess.user.id)) {
      byUserId.set(sess.user.id, { token: tok, user: sess.user, expiresAt: sess.expiresAt });
    }
  }
  return Array.from(byUserId.values());
}

/**
 * Pure Web-Standards request handler for OCRYX on Cloudflare Workers.
 * Reuses existing provider adapters, prompts, Zod schemas, and privacy-first logger.
 * Zero `node:*` imports.
 */
export async function handleWorkerRequest(
  request: Request,
  options: HandleWorkerOptions
): Promise<Response> {
  const config = parseWorkerConfig(options.env);
  const registry = options.registry ?? createProviderRegistry();
  const repo = options.repo;
  const verifier = options.googleVerifier ?? verifyGoogleIdTokenWeb;
  const limiter =
    options.limiter ??
    new WorkerUsageLimiter(
      config.rateLimitWindowMs,
      config.rateLimitMaxRequests,
      config.dailyRequestQuota
    );

  const isProd = config.nodeEnv === 'production';
  const allowSet = new Set(config.corsOrigins);
  const origin = request.headers.get('origin');
  const corsHeaders: Record<string, string> = {};

  if (origin) {
    if (isAllowedOrigin(origin, allowSet, config.nodeEnv)) {
      corsHeaders['Access-Control-Allow-Origin'] = origin;
      corsHeaders['Access-Control-Allow-Credentials'] = 'true';
      corsHeaders.Vary = 'Origin';
      corsHeaders['Access-Control-Allow-Methods'] = 'GET,POST,PUT,PATCH,DELETE,OPTIONS';
      corsHeaders['Access-Control-Allow-Headers'] =
        'Content-Type, Authorization, X-Client-Id, X-Provider-Api-Key';
      corsHeaders['Access-Control-Max-Age'] = '600';
    } else if (request.method === 'OPTIONS') {
      return jsonResponse(
        { error: { code: 'CORS_ORIGIN_DENIED', message: 'Origin is not permitted by CORS policy.' } },
        403,
        {}
      );
    }
  }

  if (request.method === 'OPTIONS') {
    const headers = new Headers();
    applyBaseHeaders(headers, true, corsHeaders);
    return new Response(null, { status: 204, headers });
  }

  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();
  const maxBodyBytes = Math.ceil(config.maxImageBytes * 1.4) + 256 * 1024;
  const sessionMaxAge = Math.floor(config.sessionTtlMs / 1000);
  const cookieBase = { path: '/', sameSite: config.cookieSameSite, secure: isProd };
  const oauthCookieBase = { path: '/api/auth/google', sameSite: 'Lax' as const, secure: isProd };

  const setSessionCookies = (token: string, allTokens: string[]): string[] => {
    const deduped = Array.from(new Set(allTokens.filter((t) => t.length >= 16))).slice(
      0,
      MAX_SAVED_ACCOUNTS
    );
    return [
      formatCookie(SESSION_COOKIE_NAME, token, { ...cookieBase, maxAge: sessionMaxAge }),
      formatCookie(ACCOUNTS_COOKIE_NAME, deduped.join(','), {
        ...cookieBase,
        maxAge: deduped.length > 0 ? sessionMaxAge : 0,
      }),
    ];
  };

  const clearAuthCookies = (): string[] => [
    formatCookie(SESSION_COOKIE_NAME, '', { ...cookieBase, maxAge: 0 }),
  ];

  // Defense-in-depth CSRF Origin/Referer verification on cookie-authenticated mutations
  if (pathname.startsWith('/api/') && MUTATING_METHODS.has(method)) {
    const authHeader = request.headers.get('authorization');
    const isBearer = Boolean(authHeader && authHeader.startsWith('Bearer '));
    const hasSessionCookie = Boolean(parseCookies(request.headers.get('cookie'))[SESSION_COOKIE_NAME]);

    if (!isBearer && hasSessionCookie) {
      if (origin) {
        if (!isAllowedOrigin(origin, allowSet, config.nodeEnv)) {
          return jsonResponse(
            {
              error: {
                code: 'CSRF_ORIGIN_DENIED',
                message: 'Cross-site request blocked by origin verification.',
              },
            },
            403,
            corsHeaders
          );
        }
      } else {
        const referer = request.headers.get('referer');
        if (referer) {
          try {
            const refOrigin = new URL(referer).origin;
            if (!isAllowedOrigin(refOrigin, allowSet, config.nodeEnv)) {
              return jsonResponse(
                {
                  error: {
                    code: 'CSRF_ORIGIN_DENIED',
                    message: 'Cross-site request blocked by referer verification.',
                  },
                },
                403,
                corsHeaders
              );
            }
          } catch {
            return jsonResponse(
              { error: { code: 'CSRF_ORIGIN_DENIED', message: 'Invalid referer header.' } },
              403,
              corsHeaders
            );
          }
        }
      }
    }
  }

  // Optional auth resolution
  const sessionToken = extractSessionToken(request);
  const activeSession = sessionToken ? await repo.getSessionWithUser(sessionToken) : null;
  const authUser = activeSession?.user ?? null;

  const isGoogleOAuthConfigured = Boolean(config.google.clientId && config.google.clientSecret);
  const isGoogleTokenConfigured = Boolean(config.google.clientId);

  const requireAuthResponse = () =>
    jsonResponse(
      {
        error: {
          code: 'AUTH_REQUIRED',
          message: 'Authentication required. Please sign in with Google to access this resource.',
        },
      },
      401,
      corsHeaders
    );

  try {
    // ── Health & Providers ────────────────────────────────────────────────────
    if (method === 'GET' && pathname === '/api/health') {
      const providers = getStatuses(registry, config);
      return jsonResponse(
        {
          status: 'ok',
          service: 'ocryx-api',
          runtime: 'cloudflare-workers',
          version: '1.0.0',
          defaultProvider: config.defaultProvider,
          aiConfigured: providers.some((p) => p.configured),
          allowByok: config.allowByok,
          historyStored: false,
          providers,
        },
        200,
        corsHeaders
      );
    }

    if (method === 'GET' && pathname === '/api/providers') {
      return jsonResponse(
        {
          defaultProvider: config.defaultProvider,
          allowByok: config.allowByok,
          providers: getStatuses(registry, config),
        },
        200,
        corsHeaders
      );
    }

    // ── Auth ──────────────────────────────────────────────────────────────────
    if (method === 'GET' && pathname === '/api/auth/config') {
      return jsonResponse(
        {
          googleConfigured: isGoogleTokenConfigured,
          googleOAuthConfigured: isGoogleOAuthConfigured,
          googleClientId: config.google.clientId || null,
        },
        200,
        corsHeaders
      );
    }

    if (method === 'GET' && pathname === '/api/auth/me') {
      if (!authUser) return jsonResponse({ authenticated: false, user: null }, 200, corsHeaders);
      return jsonResponse({ authenticated: true, user: serializeUser(authUser) }, 200, corsHeaders);
    }

    if (method === 'GET' && pathname === '/api/auth/google/start') {
      if (!isGoogleOAuthConfigured) {
        return jsonResponse(
          {
            error: {
              code: 'GOOGLE_OAUTH_NOT_CONFIGURED',
              message:
                'Google OAuth is not configured on this server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
            },
          },
          503,
          corsHeaders
        );
      }
      const state = generateOpaqueTokenWeb(24);
      const codeVerifier = generateOpaqueTokenWeb(32);
      const codeChallenge = await sha256Base64Url(codeVerifier);

      const params = new URLSearchParams({
        client_id: config.google.clientId,
        redirect_uri: config.google.redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        access_type: 'online',
        prompt: 'select_account',
      });

      return redirectResponse(
        `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
        corsHeaders,
        [
          formatCookie(OAUTH_STATE_COOKIE, state, { ...oauthCookieBase, maxAge: 600 }),
          formatCookie(OAUTH_VERIFIER_COOKIE, codeVerifier, { ...oauthCookieBase, maxAge: 600 }),
        ]
      );
    }

    if (method === 'GET' && pathname === '/api/auth/google/callback') {
      const clearOAuth = [
        formatCookie(OAUTH_STATE_COOKIE, '', { ...oauthCookieBase, maxAge: 0 }),
        formatCookie(OAUTH_VERIFIER_COOKIE, '', { ...oauthCookieBase, maxAge: 0 }),
      ];
      const fail = (reason: string) =>
        redirectResponse(
          `${config.frontendUrl}/settings?auth_error=${encodeURIComponent(reason)}`,
          corsHeaders,
          clearOAuth
        );

      if (!isGoogleOAuthConfigured) return fail('oauth_not_configured');

      const code = url.searchParams.get('code') ?? undefined;
      const state = url.searchParams.get('state') ?? undefined;
      const error = url.searchParams.get('error') ?? undefined;
      if (error) return fail('google_denied');

      const cookies = parseCookies(request.headers.get('cookie'));
      const expectedState = cookies[OAUTH_STATE_COOKIE] ?? '';
      const codeVerifier = cookies[OAUTH_VERIFIER_COOKIE] ?? '';
      if (!code || !state || !expectedState || !codeVerifier || !safeEqualWeb(state, expectedState)) {
        return fail('invalid_state');
      }

      try {
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: config.google.clientId,
            client_secret: config.google.clientSecret,
            redirect_uri: config.google.redirectUri,
            grant_type: 'authorization_code',
            code_verifier: codeVerifier,
          }),
        });
        if (!tokenRes.ok) return fail('token_exchange_failed');

        const tokenJson = (await tokenRes.json()) as { id_token?: string };
        if (!tokenJson.id_token) return fail('missing_id_token');

        const identity = await verifier(tokenJson.id_token, config.google.clientId);
        const { user, isNewUser } = await repo.upsertGoogleUser({
          ...identity,
          defaultProvider: config.defaultProvider,
        });
        const session = await repo.createSession(
          user.id,
          config.sessionTtlMs,
          request.headers.get('user-agent') ?? undefined
        );
        const existing = (await resolveSavedAccounts(request, repo)).filter(
          (entry) => entry.user.id !== user.id
        );
        const cookiesOut = [
          ...clearOAuth,
          ...setSessionCookies(session.rawToken, [session.rawToken, ...existing.map((e) => e.token)]),
        ];

        logger.info('google_login_success', { isNewUser, userId: user.id });
        return redirectResponse(`${config.frontendUrl}/settings?signed_in=1`, corsHeaders, cookiesOut);
      } catch {
        logger.warn('google_oauth_callback_failed');
        return fail('verification_failed');
      }
    }

    if (method === 'POST' && pathname === '/api/auth/google/token') {
      if (!isGoogleTokenConfigured) {
        return jsonResponse(
          {
            error: {
              code: 'GOOGLE_AUTH_NOT_CONFIGURED',
              message: 'Google authentication is not configured. Set GOOGLE_CLIENT_ID.',
            },
          },
          503,
          corsHeaders
        );
      }
      const bodyResult = await readJsonBody(request, maxBodyBytes);
      if (!bodyResult.ok) {
        return jsonResponse(
          { error: { code: bodyResult.code, message: bodyResult.message } },
          bodyResult.status,
          corsHeaders
        );
      }
      const parsed = idTokenSchema.safeParse(bodyResult.data);
      if (!parsed.success) {
        return jsonResponse(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid authentication payload.',
            },
          },
          400,
          corsHeaders
        );
      }
      try {
        const identity = await verifier(parsed.data.idToken, config.google.clientId);
        const { user, isNewUser } = await repo.upsertGoogleUser({
          ...identity,
          defaultProvider: config.defaultProvider,
        });
        const session = await repo.createSession(
          user.id,
          config.sessionTtlMs,
          request.headers.get('user-agent') ?? undefined
        );
        const existing = (await resolveSavedAccounts(request, repo)).filter(
          (entry) => entry.user.id !== user.id
        );
        logger.info('google_token_login_success', { isNewUser, userId: user.id });
        return jsonResponse(
          {
            authenticated: true,
            isNewUser,
            user: serializeUser(user),
            expiresAt: session.expiresAt,
            ...(parsed.data.returnBearerToken ? { sessionToken: session.rawToken } : {}),
          },
          isNewUser ? 201 : 200,
          corsHeaders,
          setSessionCookies(session.rawToken, [session.rawToken, ...existing.map((e) => e.token)])
        );
      } catch {
        logger.warn('google_token_verification_failed');
        return jsonResponse(
          {
            error: {
              code: 'INVALID_GOOGLE_TOKEN',
              message: 'Could not verify the provided Google identity token.',
            },
          },
          401,
          corsHeaders
        );
      }
    }

    if (method === 'POST' && pathname === '/api/auth/refresh') {
      if (!authUser || !sessionToken) return requireAuthResponse();
      const refreshed = await repo.refreshSession(sessionToken, config.sessionTtlMs);
      if (!refreshed) {
        return jsonResponse(
          { error: { code: 'SESSION_EXPIRED', message: 'Session has expired. Please sign in again.' } },
          401,
          corsHeaders,
          clearAuthCookies()
        );
      }
      return jsonResponse(
        { ok: true, expiresAt: refreshed.expiresAt, user: serializeUser(authUser) },
        200,
        corsHeaders,
        [formatCookie(SESSION_COOKIE_NAME, sessionToken, { ...cookieBase, maxAge: sessionMaxAge })]
      );
    }

    if (method === 'GET' && pathname === '/api/auth/accounts') {
      const saved = await resolveSavedAccounts(request, repo);
      const activeUserId = authUser?.id ?? null;
      return jsonResponse(
        {
          activeUserId,
          accounts: saved.map((entry) => ({
            ...serializeUser(entry.user),
            active: entry.user.id === activeUserId,
            expiresAt: entry.expiresAt,
          })),
        },
        200,
        corsHeaders
      );
    }

    if (method === 'POST' && pathname === '/api/auth/switch') {
      const bodyResult = await readJsonBody(request, maxBodyBytes);
      if (!bodyResult.ok) {
        return jsonResponse(
          { error: { code: bodyResult.code, message: bodyResult.message } },
          bodyResult.status,
          corsHeaders
        );
      }
      const parsed = accountUserIdSchema.safeParse(bodyResult.data);
      if (!parsed.success) {
        return jsonResponse(
          { error: { code: 'VALIDATION_ERROR', message: 'Valid userId is required.' } },
          400,
          corsHeaders
        );
      }
      const saved = await resolveSavedAccounts(request, repo);
      const target = saved.find((entry) => entry.user.id === parsed.data.userId);
      if (!target) {
        return jsonResponse(
          {
            error: {
              code: 'ACCOUNT_NOT_AUTHENTICATED',
              message: 'That Google account is not signed in on this device.',
            },
          },
          403,
          corsHeaders
        );
      }
      logger.info('account_switched', { userId: target.user.id });
      return jsonResponse(
        { ok: true, authenticated: true, user: serializeUser(target.user) },
        200,
        corsHeaders,
        setSessionCookies(target.token, [
          target.token,
          ...saved.filter((e) => e.user.id !== target.user.id).map((e) => e.token),
        ])
      );
    }

    if (method === 'POST' && pathname === '/api/auth/accounts/remove') {
      const bodyResult = await readJsonBody(request, maxBodyBytes);
      if (!bodyResult.ok) {
        return jsonResponse(
          { error: { code: bodyResult.code, message: bodyResult.message } },
          bodyResult.status,
          corsHeaders
        );
      }
      const parsed = accountUserIdSchema.safeParse(bodyResult.data);
      if (!parsed.success) {
        return jsonResponse(
          { error: { code: 'VALIDATION_ERROR', message: 'Valid userId is required.' } },
          400,
          corsHeaders
        );
      }
      const saved = await resolveSavedAccounts(request, repo);
      const target = saved.find((entry) => entry.user.id === parsed.data.userId);
      if (target) await repo.deleteSession(target.token);

      const remaining = saved.filter((entry) => entry.user.id !== parsed.data.userId);
      const cookiesOut = [
        formatCookie(ACCOUNTS_COOKIE_NAME, remaining.map((e) => e.token).join(','), {
          ...cookieBase,
          maxAge: remaining.length > 0 ? sessionMaxAge : 0,
        }),
      ];
      let nextActive: UserRecord | null = authUser;
      if (authUser?.id === parsed.data.userId) {
        const replacement = remaining[0] ?? null;
        if (replacement) {
          cookiesOut.push(
            formatCookie(SESSION_COOKIE_NAME, replacement.token, {
              ...cookieBase,
              maxAge: sessionMaxAge,
            })
          );
          nextActive = replacement.user;
        } else {
          cookiesOut.push(formatCookie(SESSION_COOKIE_NAME, '', { ...cookieBase, maxAge: 0 }));
          nextActive = null;
        }
      }
      return jsonResponse(
        {
          ok: true,
          authenticated: Boolean(nextActive),
          user: nextActive ? serializeUser(nextActive) : null,
          accounts: remaining.map((entry) => ({
            ...serializeUser(entry.user),
            active: entry.user.id === nextActive?.id,
            expiresAt: entry.expiresAt,
          })),
        },
        200,
        corsHeaders,
        cookiesOut
      );
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      if (sessionToken) await repo.deleteSession(sessionToken);
      const remaining = (await resolveSavedAccounts(request, repo)).filter(
        (e) => e.token !== sessionToken
      );
      if (remaining[0]) {
        return jsonResponse(
          { ok: true, authenticated: true, user: serializeUser(remaining[0].user) },
          200,
          corsHeaders,
          setSessionCookies(remaining[0].token, remaining.map((e) => e.token))
        );
      }
      return jsonResponse(
        { ok: true, authenticated: false, user: null },
        200,
        corsHeaders,
        [
          formatCookie(SESSION_COOKIE_NAME, '', { ...cookieBase, maxAge: 0 }),
          formatCookie(ACCOUNTS_COOKIE_NAME, '', { ...cookieBase, maxAge: 0 }),
        ]
      );
    }

    // ── Settings (All strictly require authentication) ────────────────────────
    if (pathname === '/api/settings' || pathname.startsWith('/api/settings/')) {
      if (!authUser) return requireAuthResponse();

      if (method === 'GET' && pathname === '/api/settings') {
        const savedKeys = await repo.listUserApiKeys(authUser.id);
        const keyMap = new Map(savedKeys.map((k) => [k.provider, k]));
        const providers = (['gemini', 'openai', 'anthropic'] as ProviderId[]).map((id) => {
          const adapter = registry[id];
          const saved = keyMap.get(id);
          return {
            id,
            label: adapter.label,
            defaultModel: config.providers[id].defaultModel,
            supportsImages: adapter.supportsImages,
            connected: Boolean(saved),
            keyHint: saved?.keyHint ?? null,
            status: saved?.status ?? 'disconnected',
            lastTestedAt: saved?.lastTestedAt ?? null,
            updatedAt: saved?.updatedAt ?? null,
            serverFallbackAvailable: Boolean(config.providers[id].apiKey),
            docsUrl: PROVIDER_META[id].docsUrl,
            instructions: PROVIDER_META[id].instructions,
          };
        });
        return jsonResponse(
          {
            defaultProvider: authUser.defaultProvider,
            settingsVersion: authUser.settingsVersion,
            providers,
          },
          200,
          corsHeaders
        );
      }

      const keyMatch = /^\/api\/settings\/keys\/([^/]+)$/.exec(pathname);
      if (keyMatch && (method === 'PUT' || method === 'DELETE')) {
        const providerParsed = providerParamSchema.safeParse(keyMatch[1]);
        if (!providerParsed.success) {
          return jsonResponse(
            { error: { code: 'UNSUPPORTED_PROVIDER', message: 'Unsupported AI provider.' } },
            400,
            corsHeaders
          );
        }
        const provider = providerParsed.data;

        if (method === 'PUT') {
          const bodyResult = await readJsonBody(request, maxBodyBytes);
          if (!bodyResult.ok) {
            return jsonResponse(
              { error: { code: bodyResult.code, message: bodyResult.message } },
              bodyResult.status,
              corsHeaders
            );
          }
          const bodyParsed = saveKeySchema.safeParse(bodyResult.data);
          if (!bodyParsed.success) {
            return jsonResponse(
              {
                error: {
                  code: 'VALIDATION_ERROR',
                  message: bodyParsed.error.issues[0]?.message ?? 'Invalid API key payload.',
                },
              },
              400,
              corsHeaders
            );
          }
          const encrypted = await encryptSecretWeb(bodyParsed.data.apiKey, config.encryptionMasterKey);
          const keyHint = maskApiKeyWeb(bodyParsed.data.apiKey);
          const { meta, settingsVersion } = await repo.upsertUserApiKey(
            authUser.id,
            provider,
            encrypted,
            keyHint,
            'connected'
          );
          logger.info('user_api_key_saved', { userId: authUser.id, provider, keyHint });
          return jsonResponse(
            {
              ok: true,
              provider: meta.provider,
              connected: true,
              keyHint: meta.keyHint,
              status: meta.status,
              updatedAt: meta.updatedAt,
              settingsVersion,
            },
            200,
            corsHeaders
          );
        }

        const { deleted, settingsVersion } = await repo.deleteUserApiKey(authUser.id, provider);
        logger.info('user_api_key_removed', { userId: authUser.id, provider, deleted });
        return jsonResponse(
          { ok: true, provider, connected: false, deleted, settingsVersion },
          200,
          corsHeaders
        );
      }

      const testMatch = /^\/api\/settings\/keys\/([^/]+)\/test$/.exec(pathname);
      if (testMatch && method === 'POST') {
        const providerParsed = providerParamSchema.safeParse(testMatch[1]);
        if (!providerParsed.success) {
          return jsonResponse(
            { error: { code: 'UNSUPPORTED_PROVIDER', message: 'Unsupported AI provider.' } },
            400,
            corsHeaders
          );
        }
        const provider = providerParsed.data;
        const saved = await repo.getUserApiKey(authUser.id, provider);
        if (!saved) {
          return jsonResponse(
            {
              error: {
                code: 'KEY_NOT_FOUND',
                message: `No API key is saved for ${provider}. Add a key first.`,
              },
            },
            404,
            corsHeaders
          );
        }
        let plainKey: string;
        try {
          const decrypted = await decryptSecretWithFallbackWeb(
            saved.encrypted,
            config.encryptionMasterKey,
            config.previousEncryptionKeys
          );
          plainKey = decrypted.plaintext;
        } catch {
          return jsonResponse(
            {
              error: {
                code: 'DECRYPTION_FAILED',
                message: 'Could not decrypt stored credential. Re-enter the API key to rotate it.',
              },
            },
            500,
            corsHeaders
          );
        }

        const adapter = registry[provider];
        const startedAt = Date.now();
        try {
          await adapter.generate({
            systemPrompt: 'Respond with exactly the single word OK.',
            userPrompt: 'Connection check. Reply OK.',
            model: config.providers[provider].defaultModel,
            apiKey: plainKey,
            maxOutputTokens: 16,
            timeoutMs: Math.min(config.aiRequestTimeoutMs, 15000),
          });
          const latencyMs = Date.now() - startedAt;
          const updated = await repo.updateUserApiKeyStatus(authUser.id, provider, 'connected');
          logger.info('user_api_key_tested', { userId: authUser.id, provider, status: 'connected', latencyMs });
          return jsonResponse(
            {
              ok: true,
              provider,
              status: 'connected',
              message: `${adapter.label} connection verified.`,
              latencyMs,
              lastTestedAt: updated?.lastTestedAt ?? new Date().toISOString(),
            },
            200,
            corsHeaders
          );
        } catch (err) {
          const latencyMs = Date.now() - startedAt;
          const isAuthErr = err instanceof ProviderError && err.statusCode === 401;
          const nextStatus = isAuthErr ? 'invalid' : saved.status;
          const updated = await repo.updateUserApiKeyStatus(authUser.id, provider, nextStatus);
          const message =
            err instanceof ProviderError
              ? err.message
              : `Failed to verify ${adapter.label} connection.`;
          logger.warn('user_api_key_test_failed', {
            userId: authUser.id,
            provider,
            status: nextStatus,
            code: err instanceof ProviderError ? err.code : 'TEST_ERROR',
          });
          return jsonResponse(
            {
              ok: false,
              provider,
              status: nextStatus,
              message,
              latencyMs,
              lastTestedAt: updated?.lastTestedAt ?? new Date().toISOString(),
            },
            isAuthErr ? 400 : 502,
            corsHeaders
          );
        }
      }

      if (method === 'PATCH' && pathname === '/api/settings/preferences') {
        const bodyResult = await readJsonBody(request, maxBodyBytes);
        if (!bodyResult.ok) {
          return jsonResponse(
            { error: { code: bodyResult.code, message: bodyResult.message } },
            bodyResult.status,
            corsHeaders
          );
        }
        const parsed = preferencesSchema.safeParse(bodyResult.data);
        if (!parsed.success) {
          return jsonResponse(
            {
              error: {
                code: 'VALIDATION_ERROR',
                message: parsed.error.issues[0]?.message ?? 'Invalid preferences payload.',
              },
            },
            400,
            corsHeaders
          );
        }
        const result = await repo.updateDefaultProvider(
          authUser.id,
          parsed.data.defaultProvider,
          parsed.data.expectedVersion
        );
        if (!result.ok) {
          return jsonResponse(
            {
              error: {
                code: 'VERSION_CONFLICT',
                message: 'Settings were updated on another device. Reloading latest state.',
              },
              defaultProvider: result.user?.defaultProvider ?? authUser.defaultProvider,
              settingsVersion: result.user?.settingsVersion ?? authUser.settingsVersion,
            },
            409,
            corsHeaders
          );
        }
        logger.info('user_preferences_updated', {
          userId: authUser.id,
          defaultProvider: result.user.defaultProvider,
          settingsVersion: result.user.settingsVersion,
        });
        return jsonResponse(
          {
            ok: true,
            defaultProvider: result.user.defaultProvider,
            settingsVersion: result.user.settingsVersion,
          },
          200,
          corsHeaders
        );
      }
    }

    // ── Usage ─────────────────────────────────────────────────────────────────
    if (method === 'GET' && pathname === '/api/usage') {
      const clientKey = await limiter.getClientKey(request);
      return jsonResponse(
        {
          quota: limiter.getQuota(clientKey),
          historyStored: false,
          note: 'Only anonymous daily request counters are kept in isolate memory for rate limiting.',
        },
        200,
        corsHeaders
      );
    }

    // ── Solve ─────────────────────────────────────────────────────────────────
    if (method === 'POST' && pathname === '/api/solve') {
      const bodyResult = await readJsonBody(request, maxBodyBytes);
      if (!bodyResult.ok) {
        return jsonResponse(
          { error: { code: bodyResult.code, message: bodyResult.message } },
          bodyResult.status,
          corsHeaders
        );
      }
      const schema = createSolveRequestSchema(config.maxQuestionChars, config.maxImageBytes);
      const parsed = schema.safeParse(bodyResult.data);
      if (!parsed.success) {
        return jsonResponse(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
              details: parsed.error.issues.map((i) => ({
                field: i.path.join('.'),
                message: i.message,
              })),
            },
          },
          400,
          corsHeaders
        );
      }

      const payload = normalizeImageData(parsed.data);
      const clientKey = await limiter.getClientKey(request);
      const providerId: ProviderId =
        payload.provider ?? authUser?.defaultProvider ?? config.defaultProvider;
      const adapter = registry[providerId];
      if (!adapter) {
        return jsonResponse(
          { error: { code: 'UNSUPPORTED_PROVIDER', message: `Unsupported AI provider: ${providerId}` } },
          400,
          corsHeaders
        );
      }
      if (payload.image && !adapter.supportsImages) {
        return jsonResponse(
          {
            error: {
              code: 'IMAGE_UNSUPPORTED',
              message: `Provider "${adapter.label}" does not support image questions.`,
            },
          },
          400,
          corsHeaders
        );
      }

      const byokHeader = request.headers.get('x-provider-api-key');
      const headerByokKey =
        config.allowByok && byokHeader && byokHeader.trim().length >= 8 ? byokHeader.trim() : '';

      let accountStoredKey = '';
      if (!headerByokKey && authUser) {
        const stored = await repo.getUserApiKey(authUser.id, providerId);
        if (stored) {
          try {
            const decrypted = await decryptSecretWithFallbackWeb(
              stored.encrypted,
              config.encryptionMasterKey,
              config.previousEncryptionKeys
            );
            accountStoredKey = decrypted.plaintext;
          } catch {
            return jsonResponse(
              {
                error: {
                  code: 'DECRYPTION_FAILED',
                  message: `Could not decrypt your saved ${adapter.label} key. Please re-save it in API Settings.`,
                  provider: providerId,
                },
              },
              500,
              corsHeaders
            );
          }
        }
      }

      const serverKey = config.providers[providerId].apiKey;
      const apiKey = headerByokKey || accountStoredKey || serverKey;
      const accessMode = headerByokKey || accountStoredKey ? 'byok' : 'owner-funded';
      if (!apiKey) {
        return jsonResponse(
          {
            error: {
              code: 'PROVIDER_NOT_CONFIGURED',
              message: authUser
                ? `No API key is connected for ${adapter.label}. Add your key in API Settings (/settings) or switch to a connected provider.`
                : config.allowByok
                  ? `No server API key is configured for ${adapter.label}. Sign in with Google to save your encrypted key in API Settings, or provide one via header.`
                  : `No server API key is configured for ${adapter.label}.`,
              provider: providerId,
            },
          },
          503,
          corsHeaders
        );
      }

      const limitResult = limiter.checkAndConsume(clientKey);
      if (!limitResult.allowed) {
        const extra: Record<string, string> = {};
        if (limitResult.retryAfterSec) extra['Retry-After'] = String(limitResult.retryAfterSec);
        return jsonResponse(
          {
            error: {
              code: limitResult.reason === 'DAILY_QUOTA' ? 'DAILY_QUOTA_EXCEEDED' : 'RATE_LIMIT_EXCEEDED',
              message:
                limitResult.reason === 'DAILY_QUOTA'
                  ? 'Daily request quota reached. Please try again tomorrow.'
                  : `Too many requests. Please wait ${limitResult.retryAfterSec ?? 1} seconds and try again.`,
            },
            quota: limitResult.quota,
          },
          429,
          corsHeaders,
          [],
          extra
        );
      }

      const model = payload.model ?? config.providers[providerId].defaultModel;
      const startedAt = Date.now();
      const result = await adapter.generate({
        systemPrompt: MODE_SYSTEM_PROMPTS[payload.mode],
        userPrompt: buildUserPrompt(payload.question, Boolean(payload.image), payload.mode),
        image: payload.image,
        model,
        apiKey,
        maxOutputTokens: config.aiMaxOutputTokens,
        timeoutMs: config.aiRequestTimeoutMs,
        signal: request.signal,
      });

      const latencyMs = Date.now() - startedAt;
      logger.info('solve_completed', {
        clientHash: clientKey,
        mode: payload.mode,
        provider: result.provider,
        model: result.model,
        accessMode,
        hasImage: Boolean(payload.image),
        questionLength: payload.question.length,
        latencyMs,
        inputTokens: result.usage?.inputTokens,
        outputTokens: result.usage?.outputTokens,
      });

      const responseBody: SolveResponse = {
        answer: result.answer,
        mode: payload.mode,
        detectedType: extractDetectedType(result.answer, payload.mode),
        provider: result.provider,
        model: result.model,
        accessMode,
        usage: result.usage,
        quota: limitResult.quota,
      };
      return jsonResponse(responseBody, 200, corsHeaders);
    }

    return jsonResponse(
      { error: { code: 'NOT_FOUND', message: 'Endpoint not found.' } },
      404,
      corsHeaders
    );
  } catch (err) {
    if (err instanceof ProviderError) {
      if (err.code === 'CLIENT_ABORTED') {
        const headers = new Headers();
        applyBaseHeaders(headers, true, corsHeaders);
        return new Response(null, { status: 499, headers });
      }
      logger.warn('provider_error', {
        provider: err.provider,
        code: err.code,
        statusCode: err.statusCode,
      });
      return jsonResponse(
        { error: { code: err.code, message: err.message, provider: err.provider } },
        err.statusCode,
        corsHeaders
      );
    }
    logger.error('unhandled_error', {
      errorType: err instanceof Error ? err.name : 'UnknownError',
    });
    return jsonResponse(
      { error: { code: 'INTERNAL_ERROR', message: 'An unexpected server error occurred.' } },
      500,
      corsHeaders
    );
  }
}
