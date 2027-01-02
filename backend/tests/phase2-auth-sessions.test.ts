import crypto from 'node:crypto';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { AppConfig } from '../src/config.js';
import { OcryxDatabase } from '../src/db.js';
import { MODE_SYSTEM_PROMPTS } from '../src/prompts.js';
import type { ProviderRegistry } from '../src/providers/index.js';
import type { GoogleTokenVerifier } from '../src/routes/auth.js';
import type { ProviderId, ProviderRequest } from '../src/types.js';

function makeConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    port: 0,
    nodeEnv: 'test',
    corsOrigins: ['http://localhost:5173'],
    defaultProvider: 'gemini',
    aiRequestTimeoutMs: 5000,
    aiMaxOutputTokens: 256,
    rateLimitWindowMs: 60_000,
    rateLimitMaxRequests: 100,
    dailyRequestQuota: 500,
    maxQuestionChars: 12000,
    maxImageBytes: 4 * 1024 * 1024,
    allowByok: true,
    databasePath: ':memory:',
    encryptionMasterKey: crypto.randomBytes(32),
    previousEncryptionKeys: [],
    sessionTtlMs: 24 * 60 * 60 * 1000,
    frontendUrl: 'http://localhost:5173',
    google: {
      clientId: 'test-client.apps.googleusercontent.com',
      clientSecret: 'test-client-secret',
      redirectUri: 'http://localhost:8787/api/auth/google/callback',
    },
    providers: {
      gemini: { apiKey: '', defaultModel: 'gemini-2.5-flash' },
      anthropic: { apiKey: '', defaultModel: 'claude-sonnet-4-6' },
      openai: { apiKey: '', defaultModel: 'gpt-4o-mini' },
    },
    ...overrides,
  };
}

function makeRegistry(): ProviderRegistry {
  const mk = (id: ProviderId, label: string) => ({
    id,
    label,
    supportsImages: true,
    generate: vi.fn(async (req: ProviderRequest) => ({
      answer: `ok:${id}`,
      provider: id,
      model: req.model,
    })),
  });
  return {
    gemini: mk('gemini', 'Google Gemini'),
    openai: mk('openai', 'OpenAI'),
    anthropic: mk('anthropic', 'Anthropic Claude'),
  };
}

const mockVerifier: GoogleTokenVerifier = async (token) => {
  if (token === 'oauth-id-token-alice-12345') {
    return { googleSub: 'sub-oauth-alice', email: 'alice-oauth@example.com', name: 'Alice OAuth' };
  }
  if (token === 'oauth-id-token-bob-1234567') {
    return { googleSub: 'sub-oauth-bob', email: 'bob-oauth@example.com', name: 'Bob OAuth' };
  }
  throw new Error('Invalid token');
};

function mergeCookies(existing: string[], setCookies: string[] = []): string[] {
  const map = new Map<string, string>();
  for (const c of [...existing, ...setCookies]) {
    const pair = c.split(';')[0] ?? '';
    const eq = pair.indexOf('=');
    if (eq > 0) map.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
  return Array.from(map.entries()).map(([k, v]) => `${k}=${v}`);
}

function cookieValue(setCookies: string[], name: string): string {
  for (const c of setCookies) {
    const pair = c.split(';')[0] ?? '';
    if (pair.startsWith(`${name}=`)) return decodeURIComponent(pair.slice(name.length + 1));
  }
  return '';
}

describe('OCRYX Phase 2 — Google OAuth PKCE Flow (Mocked)', () => {
  const dbs: OcryxDatabase[] = [];

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    while (dbs.length > 0) dbs.pop()?.close();
  });

  function setup(configOverrides: Partial<AppConfig> = {}) {
    const db = new OcryxDatabase(':memory:');
    dbs.push(db);
    const { app } = createApp({
      config: makeConfig(configOverrides),
      db,
      registry: makeRegistry(),
      googleVerifier: mockVerifier,
    });
    return { app, db };
  }

  it('returns 503 when Google OAuth credentials are not configured', async () => {
    const { app } = setup({
      google: { clientId: '', clientSecret: '', redirectUri: 'http://localhost:8787/api/auth/google/callback' },
    });
    const res = await request(app).get('/api/auth/google/start');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('GOOGLE_OAUTH_NOT_CONFIGURED');
  });

  it('completes OAuth start -> PKCE callback -> HttpOnly session cookie redirect', async () => {
    const { app } = setup();
    const startRes = await request(app).get('/api/auth/google/start');
    expect(startRes.status).toBe(302);

    const redirectUrl = new URL(startRes.headers.location as string);
    expect(redirectUrl.origin).toBe('https://accounts.google.com');
    expect(redirectUrl.searchParams.get('code_challenge_method')).toBe('S256');
    const state = redirectUrl.searchParams.get('state')!;
    const setCookies = startRes.headers['set-cookie'] as unknown as string[];
    expect(cookieValue(setCookies, 'ocryx_oauth_state')).toBe(state);
    expect(cookieValue(setCookies, 'ocryx_oauth_verifier').length).toBeGreaterThan(20);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ id_token: 'oauth-id-token-alice-12345' }), { status: 200 }))
    );

    const cbRes = await request(app)
      .get(`/api/auth/google/callback?code=authcode123&state=${encodeURIComponent(state)}`)
      .set('Cookie', mergeCookies([], setCookies));

    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.location).toBe('http://localhost:5173/settings?signed_in=1');
    const cbCookies = cbRes.headers['set-cookie'] as unknown as string[];
    expect(cbCookies.some((c) => c.startsWith('ocryx_session=') && c.includes('HttpOnly'))).toBe(true);
    expect(cbCookies.some((c) => c.startsWith('ocryx_oauth_state=') && c.includes('Max-Age=0'))).toBe(true);
    expect(cbCookies.some((c) => c.startsWith('ocryx_oauth_verifier=') && c.includes('Max-Age=0'))).toBe(true);

    const me = await request(app).get('/api/auth/me').set('Cookie', mergeCookies([], cbCookies));
    expect(me.body.authenticated).toBe(true);
    expect(me.body.user.email).toBe('alice-oauth@example.com');
  });

  it('rejects OAuth cancellation, CSRF state mismatch, missing PKCE verifier, and token errors safely', async () => {
    const { app } = setup();
    const startRes = await request(app).get('/api/auth/google/start');
    const startCookies = startRes.headers['set-cookie'] as unknown as string[];
    const state = cookieValue(startCookies, 'ocryx_oauth_state');

    // User denied / cancelled
    const denied = await request(app).get('/api/auth/google/callback?error=access_denied');
    expect(denied.status).toBe(302);
    expect(denied.headers.location).toContain('auth_error=google_denied');

    // State mismatch
    const badState = await request(app)
      .get('/api/auth/google/callback?code=abc&state=wrong-state')
      .set('Cookie', mergeCookies([], startCookies));
    expect(badState.status).toBe(302);
    expect(badState.headers.location).toContain('auth_error=invalid_state');

    // Missing PKCE code verifier cookie
    const stateOnlyCookie = [`ocryx_oauth_state=${encodeURIComponent(state)}`];
    const missingVerifier = await request(app)
      .get(`/api/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`)
      .set('Cookie', stateOnlyCookie);
    expect(missingVerifier.status).toBe(302);
    expect(missingVerifier.headers.location).toContain('auth_error=invalid_state');

    // Token exchange HTTP failure
    vi.stubGlobal('fetch', vi.fn(async () => new Response('fail', { status: 400 })));
    const exFail = await request(app)
      .get(`/api/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`)
      .set('Cookie', mergeCookies([], startCookies));
    expect(exFail.status).toBe(302);
    expect(exFail.headers.location).toContain('auth_error=token_exchange_failed');

    // Missing id_token in response
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({}), { status: 200 })));
    const noIdToken = await request(app)
      .get(`/api/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`)
      .set('Cookie', mergeCookies([], startCookies));
    expect(noIdToken.status).toBe(302);
    expect(noIdToken.headers.location).toContain('auth_error=missing_id_token');
  });
});

describe('OCRYX Phase 2 — Session Expiration, Logout Isolation, Bearer Auth & Prompts', () => {
  const dbs: OcryxDatabase[] = [];

  afterEach(() => {
    vi.restoreAllMocks();
    while (dbs.length > 0) dbs.pop()?.close();
  });

  it('rejects expired sessions cleanly on /api/auth/me and /api/settings', async () => {
    const db = new OcryxDatabase(':memory:');
    dbs.push(db);
    const { app } = createApp({
      config: makeConfig({ sessionTtlMs: -1000 }),
      db,
      registry: makeRegistry(),
      googleVerifier: mockVerifier,
    });

    const login = await request(app)
      .post('/api/auth/google/token')
      .send({ idToken: 'oauth-id-token-alice-12345' });
    const jar = mergeCookies([], login.headers['set-cookie'] as unknown as string[]);

    const me = await request(app).get('/api/auth/me').set('Cookie', jar);
    expect(me.status).toBe(200);
    expect(me.body.authenticated).toBe(false);

    const settings = await request(app).get('/api/settings').set('Cookie', jar);
    expect(settings.status).toBe(401);
  });

  it('logging out one account keeps the other saved Google account signed in', async () => {
    const db = new OcryxDatabase(':memory:');
    dbs.push(db);
    const { app } = createApp({
      config: makeConfig(),
      db,
      registry: makeRegistry(),
      googleVerifier: mockVerifier,
    });

    let jar: string[] = [];
    const alice = await request(app)
      .post('/api/auth/google/token')
      .send({ idToken: 'oauth-id-token-alice-12345' });
    jar = mergeCookies(jar, alice.headers['set-cookie'] as unknown as string[]);

    const bob = await request(app)
      .post('/api/auth/google/token')
      .set('Cookie', jar)
      .send({ idToken: 'oauth-id-token-bob-1234567' });
    jar = mergeCookies(jar, bob.headers['set-cookie'] as unknown as string[]);

    const logoutBob = await request(app).post('/api/auth/logout').set('Cookie', jar);
    expect(logoutBob.status).toBe(200);
    expect(logoutBob.body.authenticated).toBe(true);
    expect(logoutBob.body.user.email).toBe('alice-oauth@example.com');
    jar = mergeCookies(jar, logoutBob.headers['set-cookie'] as unknown as string[]);

    const accounts = await request(app).get('/api/auth/accounts').set('Cookie', jar);
    expect(accounts.body.accounts).toHaveLength(1);
    expect(accounts.body.accounts[0].email).toBe('alice-oauth@example.com');
  });

  it('supports Bearer token auth for Chrome extension and desktop companion clients', async () => {
    const db = new OcryxDatabase(':memory:');
    dbs.push(db);
    const { app } = createApp({
      config: makeConfig(),
      db,
      registry: makeRegistry(),
      googleVerifier: mockVerifier,
    });

    const login = await request(app)
      .post('/api/auth/google/token')
      .send({ idToken: 'oauth-id-token-alice-12345', returnBearerToken: true });
    expect(login.status).toBe(201);
    const token = login.body.sessionToken as string;
    expect(token.length).toBeGreaterThanOrEqual(16);

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body.authenticated).toBe(true);

    const saveKey = await request(app)
      .put('/api/settings/keys/gemini')
      .set('Authorization', `Bearer ${token}`)
      .send({ apiKey: 'AIzaBearerClientKey123456' });
    expect(saveKey.status).toBe(200);

    const solve = await request(app)
      .post('/api/solve')
      .set('Authorization', `Bearer ${token}`)
      .send({ mode: 'smart', question: 'Hello' });
    expect(solve.status).toBe(200);
    expect(solve.body.accessMode).toBe('byok');

    await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${token}`).expect(200);
    const after = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(after.body.authenticated).toBe(false);
  });

  it('uses multipurpose system prompts without NEET-only wording across all 4 modes', () => {
    for (const mode of ['mcq', 'code', 'explanation', 'smart'] as const) {
      expect(MODE_SYSTEM_PROMPTS[mode]).not.toMatch(/\bNEET\b/i);
    }
  });
});
