import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { D1OcryxRepository } from '../src/db/d1.js';
import type { ProviderRegistry } from '../src/providers/index.js';
import { ProviderError } from '../src/providers/types.js';
import workerEntry from '../src/worker.js';
import {
  type WorkerEnv,
  type WorkerGoogleTokenVerifier,
  handleWorkerRequest,
} from '../src/workers/handler.js';
import { WorkerUsageLimiter } from '../src/workers/rateLimit.js';
import { createSqliteD1Shim } from './phase6-d1-and-crypto.test.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');

function makeTestEnv(d1: WorkerEnv['DB'], overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    DB: d1,
    NODE_ENV: 'production',
    ENCRYPTION_MASTER_KEY: crypto.randomBytes(32).toString('hex'),
    FRONTEND_URL: 'https://ocryx.pages.dev',
    CORS_ORIGINS: 'https://ocryx.pages.dev',
    GOOGLE_CLIENT_ID: 'test-client-id.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'test-client-secret',
    GOOGLE_REDIRECT_URI: 'https://ocryx-api.example.workers.dev/api/auth/google/callback',
    DEFAULT_PROVIDER: 'gemini',
    ALLOW_BYOK: 'true',
    RATE_LIMIT_MAX_REQUESTS: '5',
    DAILY_REQUEST_QUOTA: '10',
    ...overrides,
  };
}

function makeMockRegistry(): ProviderRegistry {
  const makeAdapter = (id: 'gemini' | 'openai' | 'anthropic', label: string) => ({
    id,
    label,
    supportsImages: true,
    generate: vi.fn(async (req) => ({
      answer: `${id}:${req.apiKey.slice(-4)}`,
      provider: id,
      model: req.model,
      usage: { inputTokens: 10, outputTokens: 5 },
    })),
  });
  return {
    gemini: makeAdapter('gemini', 'Google Gemini'),
    openai: makeAdapter('openai', 'OpenAI'),
    anthropic: makeAdapter('anthropic', 'Anthropic Claude'),
  };
}

function getSetCookies(res: Response): string[] {
  return (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
}

function cookiePair(setCookie: string): string {
  return setCookie.split(';')[0] ?? '';
}

describe('OCRYX Phase 6 — Workers Runtime Constraints & Cloudflare Configs', () => {
  it('ensures zero node:* imports exist in Worker entry, Workers modules, or D1 repository', () => {
    const filesToCheck = [
      path.join(repoRoot, 'backend/src/worker.ts'),
      path.join(repoRoot, 'backend/src/db/d1.ts'),
      path.join(repoRoot, 'backend/src/db/repository.ts'),
      path.join(repoRoot, 'backend/src/workers/handler.ts'),
      path.join(repoRoot, 'backend/src/workers/webCrypto.ts'),
      path.join(repoRoot, 'backend/src/workers/rateLimit.ts'),
    ];
    for (const file of filesToCheck) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, `Unexpected node: import in ${file}`).not.toMatch(/from\s+['"]node:/);
    }
  });

  it('preserves legacy configs while providing valid Cloudflare Pages & Workers configs', () => {
    expect(fs.existsSync(path.join(repoRoot, 'render.yaml'))).toBe(true);
    expect(fs.existsSync(path.join(repoRoot, 'website/vercel.json'))).toBe(true);

    const wrangler = fs.readFileSync(path.join(repoRoot, 'backend/wrangler.toml'), 'utf8');
    expect(wrangler).toContain('main = "src/worker.ts"');
    expect(wrangler).toContain('binding = "DB"');
    expect(wrangler).toContain('migrations_dir = "migrations"');
    expect(wrangler).toContain('crons = ["0 */6 * * *"]');

    const redirects = fs.readFileSync(path.join(repoRoot, 'website/public/_redirects'), 'utf8');
    expect(redirects).toContain('/*    /index.html   200');

    const headers = fs.readFileSync(path.join(repoRoot, 'website/public/_headers'), 'utf8');
    expect(headers).toContain('X-Content-Type-Options: nosniff');
    expect(headers).toContain('X-Frame-Options: DENY');
  });
});

describe('OCRYX Phase 6 — Cloudflare Workers API Handler', () => {
  it('serves health, providers, security headers, strict CORS, and 404 responses', async () => {
    const { d1, sqlite } = createSqliteD1Shim();
    const env = makeTestEnv(d1);
    const repo = new D1OcryxRepository(d1);
    try {
      const healthRes = await handleWorkerRequest(
        new Request('https://ocryx-api.example.workers.dev/api/health', {
          headers: { Origin: 'https://ocryx.pages.dev' },
        }),
        { env, repo, registry: makeMockRegistry() }
      );
      expect(healthRes.status).toBe(200);
      expect(healthRes.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(healthRes.headers.get('X-Frame-Options')).toBe('DENY');
      expect(healthRes.headers.get('Cache-Control')).toContain('no-store');
      expect(healthRes.headers.get('Access-Control-Allow-Origin')).toBe('https://ocryx.pages.dev');
      const healthBody = (await healthRes.json()) as Record<string, unknown>;
      expect(healthBody.runtime).toBe('cloudflare-workers');
      expect(healthBody.historyStored).toBe(false);

      // Preflight allowed for Chrome extension origin
      const extPreflight = await handleWorkerRequest(
        new Request('https://ocryx-api.example.workers.dev/api/solve', {
          method: 'OPTIONS',
          headers: { Origin: 'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' },
        }),
        { env, repo }
      );
      expect(extPreflight.status).toBe(204);

      // Preflight blocked for disallowed origin
      const badPreflight = await handleWorkerRequest(
        new Request('https://ocryx-api.example.workers.dev/api/solve', {
          method: 'OPTIONS',
          headers: { Origin: 'https://evil.example' },
        }),
        { env, repo }
      );
      expect(badPreflight.status).toBe(403);

      const notFound = await handleWorkerRequest(
        new Request('https://ocryx-api.example.workers.dev/api/does-not-exist'),
        { env, repo }
      );
      expect(notFound.status).toBe(404);
    } finally {
      sqlite.close();
    }
  });

  it('completes OAuth PKCE start -> callback and enforces cookie security attributes', async () => {
    const { d1, sqlite } = createSqliteD1Shim();
    const env = makeTestEnv(d1, { COOKIE_SAME_SITE: 'None' });
    const repo = new D1OcryxRepository(d1);
    const verifier: WorkerGoogleTokenVerifier = async () => ({
      googleSub: 'oauth-sub-1',
      email: 'pkce@example.com',
      name: 'PKCE User',
    });

    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify({ id_token: 'mock-id-token-value-1234567890' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      const startRes = await handleWorkerRequest(
        new Request('https://ocryx-api.example.workers.dev/api/auth/google/start'),
        { env, repo, googleVerifier: verifier }
      );
      expect(startRes.status).toBe(302);
      const loc = new URL(startRes.headers.get('Location')!);
      expect(loc.searchParams.get('code_challenge_method')).toBe('S256');
      const state = loc.searchParams.get('state')!;
      const oauthCookies = getSetCookies(startRes);
      expect(oauthCookies.every((c) => c.includes('HttpOnly') && c.includes('Secure'))).toBe(true);

      const callbackRes = await handleWorkerRequest(
        new Request(
          `https://ocryx-api.example.workers.dev/api/auth/google/callback?code=authcode&state=${encodeURIComponent(state)}`,
          { headers: { Cookie: oauthCookies.map(cookiePair).join('; ') } }
        ),
        { env, repo, googleVerifier: verifier }
      );
      expect(callbackRes.status).toBe(302);
      expect(callbackRes.headers.get('Location')).toBe('https://ocryx.pages.dev/settings?signed_in=1');
      const sessionCookies = getSetCookies(callbackRes);
      const sessionCookie = sessionCookies.find((c) => c.startsWith('ocryx_session='))!;
      expect(sessionCookie).toContain('HttpOnly');
      expect(sessionCookie).toContain('Secure');
      expect(sessionCookie).toContain('SameSite=None');
    } finally {
      globalThis.fetch = origFetch;
      sqlite.close();
    }
  });

  it('handles Bearer auth, encrypted BYOK CRUD, CSRF guard, all 3 providers x 4 modes, rate limits, and scheduled prune', async () => {
    const { d1, sqlite } = createSqliteD1Shim();
    const env = makeTestEnv(d1);
    const repo = new D1OcryxRepository(d1);
    const registry = makeMockRegistry();
    const limiter = new WorkerUsageLimiter(60_000, 12, 20);
    const verifier: WorkerGoogleTokenVerifier = async (token) => ({
      googleSub: token.includes('alice') ? 'sub-alice' : 'sub-bob',
      email: token.includes('alice') ? 'alice@example.com' : 'bob@example.com',
      name: token.includes('alice') ? 'Alice' : 'Bob',
    });

    try {
      // Login Alice with returnBearerToken
      const loginRes = await handleWorkerRequest(
        new Request('https://ocryx-api.example.workers.dev/api/auth/google/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: 'fake-google-id-token-alice-1234', returnBearerToken: true }),
        }),
        { env, repo, registry, limiter, googleVerifier: verifier }
      );
      expect(loginRes.status).toBe(201);
      const loginBody = (await loginRes.json()) as { sessionToken: string; user: { id: string } };
      const aliceBearer = `Bearer ${loginBody.sessionToken}`;
      const aliceCookie = getSetCookies(loginRes).map(cookiePair).join('; ');

      // CSRF blocks cookie mutation from disallowed Origin
      const csrfBlocked = await handleWorkerRequest(
        new Request('https://ocryx-api.example.workers.dev/api/settings/keys/openai', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Cookie: aliceCookie,
            Origin: 'https://attacker.example',
          },
          body: JSON.stringify({ apiKey: 'sk-blocked-key-123456' }),
        }),
        { env, repo, registry, limiter }
      );
      expect(csrfBlocked.status).toBe(403);

      // Bearer auth saves keys for all 3 providers (never echoes plaintext)
      for (const [provider, secret] of [
        ['gemini', 'AIzaSyGeminiKeyTest0001'],
        ['openai', 'sk-OpenAIKeyTest0002'],
        ['anthropic', 'sk-ant-AnthropicTest0003'],
      ] as const) {
        const putRes = await handleWorkerRequest(
          new Request(`https://ocryx-api.example.workers.dev/api/settings/keys/${provider}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: aliceBearer },
            body: JSON.stringify({ apiKey: secret }),
          }),
          { env, repo, registry, limiter }
        );
        expect(putRes.status).toBe(200);
        const rawText = await putRes.text();
        expect(rawText).not.toContain(secret);
      }

      // All 3 providers x 4 modes succeed using decrypted stored keys
      for (const provider of ['gemini', 'openai', 'anthropic'] as const) {
        for (const mode of ['mcq', 'code', 'explanation', 'smart'] as const) {
          const solveRes = await handleWorkerRequest(
            new Request('https://ocryx-api.example.workers.dev/api/solve', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: aliceBearer },
              body: JSON.stringify({ provider, mode, question: 'Test question?' }),
            }),
            { env, repo, registry, limiter }
          );
          expect(solveRes.status).toBe(200);
          const solveBody = (await solveRes.json()) as { provider: string; mode: string; answer: string };
          expect(solveBody.provider).toBe(provider);
          expect(solveBody.mode).toBe(mode);
          expect(solveBody.answer).toMatch(new RegExp(`^${provider}:\\d{4}$`));
        }
      }

      // 13th request triggers 429 rate limit
      const limitedRes = await handleWorkerRequest(
        new Request('https://ocryx-api.example.workers.dev/api/solve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: aliceBearer },
          body: JSON.stringify({ provider: 'gemini', mode: 'mcq', question: 'Limit hit' }),
        }),
        { env, repo, registry, limiter }
      );
      expect(limitedRes.status).toBe(429);

      // Provider key test handles auth failure gracefully
      vi.mocked(registry.openai.generate).mockRejectedValueOnce(
        new ProviderError('openai', 'PROVIDER_HTTP_ERROR', 'Invalid key', 401)
      );
      const testRes = await handleWorkerRequest(
        new Request('https://ocryx-api.example.workers.dev/api/settings/keys/openai/test', {
          method: 'POST',
          headers: { Authorization: aliceBearer },
        }),
        { env, repo, registry, limiter }
      );
      expect(testRes.status).toBe(400);

      // Scheduled handler prunes expired sessions cleanly
      await repo.createSession(loginBody.user.id, -5000);
      const waits: Promise<unknown>[] = [];
      await workerEntry.scheduled(
        {},
        env,
        {
          waitUntil(p) {
            waits.push(p);
          },
        }
      );
      await Promise.all(waits);
      const remainingExpired = sqlite
        .prepare('SELECT COUNT(*) AS cnt FROM sessions WHERE expires_at <= ?')
        .get(new Date().toISOString()) as { cnt: number };
      expect(remainingExpired.cnt).toBe(0);
    } finally {
      sqlite.close();
    }
  });
});
