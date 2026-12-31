import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { AppConfig } from '../src/config.js';
import { decryptSecret, decryptSecretWithFallback, encryptSecret, maskApiKey } from '../src/crypto.js';
import { OcryxDatabase } from '../src/db.js';
import type { GoogleTokenVerifier } from '../src/routes/auth.js';
import type { ProviderRegistry } from '../src/providers/index.js';
import { ProviderError } from '../src/providers/types.js';
import type { ProviderId, ProviderRequest, StudyMode } from '../src/types.js';

const TEST_MASTER_KEY = crypto.randomBytes(32);

function makeConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    port: 0,
    nodeEnv: 'test',
    corsOrigins: ['http://localhost:5173'],
    defaultProvider: 'gemini',
    aiRequestTimeoutMs: 5000,
    aiMaxOutputTokens: 256,
    rateLimitWindowMs: 60_000,
    rateLimitMaxRequests: 50,
    dailyRequestQuota: 500,
    maxQuestionChars: 12000,
    maxImageBytes: 4 * 1024 * 1024,
    allowByok: true,
    databasePath: ':memory:',
    encryptionMasterKey: TEST_MASTER_KEY,
    previousEncryptionKeys: [],
    sessionTtlMs: 24 * 60 * 60 * 1000,
    frontendUrl: 'http://localhost:5173',
    google: {
      clientId: 'test-google-client-id.apps.googleusercontent.com',
      clientSecret: 'test-google-client-secret',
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

function makeRegistry(capture?: { calls: Array<{ provider: ProviderId; req: ProviderRequest }> }): ProviderRegistry {
  const mk = (id: ProviderId, label: string) => ({
    id,
    label,
    supportsImages: true,
    generate: vi.fn(async (req: ProviderRequest) => {
      capture?.calls.push({ provider: id, req });
      if (req.apiKey.includes('invalid')) {
        throw new ProviderError(id, 'PROVIDER_HTTP_ERROR', `${label} error (401)`, 401);
      }
      return {
        answer: `Answer from ${id}`,
        provider: id,
        model: req.model,
        usage: { inputTokens: 8, outputTokens: 4 },
      };
    }),
  });

  return {
    gemini: mk('gemini', 'Google Gemini'),
    openai: mk('openai', 'OpenAI'),
    anthropic: mk('anthropic', 'Anthropic Claude'),
  };
}

const mockGoogleVerifier: GoogleTokenVerifier = async (idToken) => {
  if (idToken === 'valid-alice-token-1234567890') {
    return {
      googleSub: 'sub-alice',
      email: 'alice@example.com',
      name: 'Alice',
      picture: 'https://example.com/alice.png',
    };
  }
  if (idToken === 'valid-bob-token-1234567890') {
    return {
      googleSub: 'sub-bob',
      email: 'bob@example.com',
      name: 'Bob',
      picture: null,
    };
  }
  throw new Error('Invalid token');
};

describe('OCRYX — Encryption Helpers (AES-256-GCM)', () => {
  it('encrypts with unique random IVs, decrypts accurately, and detects tampering', () => {
    const secret = 'AIzaSyFakeSecretKey1234567890';
    const a = encryptSecret(secret, TEST_MASTER_KEY);
    const b = encryptSecret(secret, TEST_MASTER_KEY);

    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(secret);
    expect(decryptSecret(a, TEST_MASTER_KEY)).toBe(secret);
    expect(decryptSecret(b, TEST_MASTER_KEY)).toBe(secret);
    expect(maskApiKey(secret)).toBe('••••7890');

    // Tampered ciphertext must throw authenticated decryption error
    const tampered = { ...a, authTag: Buffer.alloc(16, 1).toString('base64') };
    expect(() => decryptSecret(tampered, TEST_MASTER_KEY)).toThrow();
  });
});

describe('OCRYX — Google Auth, Encrypted Keys, Isolation & Cross-Device Sync', () => {
  const dbs: OcryxDatabase[] = [];

  afterEach(() => {
    vi.restoreAllMocks();
    while (dbs.length > 0) dbs.pop()?.close();
  });

  function setup() {
    const db = new OcryxDatabase(':memory:');
    dbs.push(db);
    const capture = { calls: [] as Array<{ provider: ProviderId; req: ProviderRequest }> };
    const { app } = createApp({
      config: makeConfig(),
      db,
      registry: makeRegistry(capture),
      googleVerifier: mockGoogleVerifier,
    });
    return { app, db, capture };
  }

  it('creates new account on first Google login, returns existing on repeat, persists session, refreshes, and logs out', async () => {
    const { app } = setup();

    // Unauthenticated /api/settings rejected
    const unauth = await request(app).get('/api/settings');
    expect(unauth.status).toBe(401);

    // Invalid token rejected
    const badLogin = await request(app)
      .post('/api/auth/google/token')
      .send({ idToken: 'bad-token-1234567890123456' });
    expect(badLogin.status).toBe(401);

    // First login creates account (201) + HttpOnly session cookie
    const first = await request(app)
      .post('/api/auth/google/token')
      .send({ idToken: 'valid-alice-token-1234567890' });
    expect(first.status).toBe(201);
    expect(first.body.isNewUser).toBe(true);
    expect(first.body.user.email).toBe('alice@example.com');
    const cookie = first.headers['set-cookie'] as unknown as string[];
    expect(cookie[0]).toContain('ocryx_session=');
    expect(cookie[0]).toContain('HttpOnly');

    // Session works on /api/auth/me
    const me = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(me.status).toBe(200);
    expect(me.body.authenticated).toBe(true);
    expect(me.body.user.name).toBe('Alice');

    // Refresh extends session
    const refreshed = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.ok).toBe(true);

    // Logout destroys session
    await request(app).post('/api/auth/logout').set('Cookie', cookie).expect(200);
    const afterLogout = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(afterLogout.body.authenticated).toBe(false);

    // Repeat login returns existing user (200, isNewUser: false)
    const second = await request(app)
      .post('/api/auth/google/token')
      .send({ idToken: 'valid-alice-token-1234567890' });
    expect(second.status).toBe(200);
    expect(second.body.isNewUser).toBe(false);
    expect(second.body.user.id).toBe(first.body.user.id);
  });

  it('encrypts API keys at rest, never exposes them in responses or logs, and isolates users strictly', async () => {
    const { app, db } = setup();
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    const aliceLogin = await request(app)
      .post('/api/auth/google/token')
      .send({ idToken: 'valid-alice-token-1234567890' });
    const aliceCookie = aliceLogin.headers['set-cookie'] as unknown as string[];

    const bobLogin = await request(app)
      .post('/api/auth/google/token')
      .send({ idToken: 'valid-bob-token-1234567890' });
    const bobCookie = bobLogin.headers['set-cookie'] as unknown as string[];

    const aliceSecret = 'sk-alice-SUPER-SECRET-KEY-9999';
    const saveRes = await request(app)
      .put('/api/settings/keys/openai')
      .set('Cookie', aliceCookie)
      .send({ apiKey: aliceSecret });

    expect(saveRes.status).toBe(200);
    expect(saveRes.body.connected).toBe(true);
    expect(saveRes.body.keyHint).toBe('••••9999');
    expect(JSON.stringify(saveRes.body)).not.toContain(aliceSecret);

    // Verify stored ciphertext in DB does NOT contain plaintext
    const storedRow = db.getUserApiKey(aliceLogin.body.user.id, 'openai');
    expect(storedRow?.encrypted.ciphertext).not.toContain(aliceSecret);

    // Verify GET /api/settings never leaks raw key
    const aliceSettings = await request(app).get('/api/settings').set('Cookie', aliceCookie);
    expect(aliceSettings.status).toBe(200);
    expect(JSON.stringify(aliceSettings.body)).not.toContain(aliceSecret);
    expect(aliceSettings.body.providers.find((p: { id: string }) => p.id === 'openai').connected).toBe(true);

    // Verify logs never contain raw key
    const allLogs = logSpy.mock.calls.map((c) => String(c[0])).join('\n');
    expect(allLogs).not.toContain(aliceSecret);

    // Verify strict user isolation: Bob cannot see, test, or delete Alice's key
    const bobSettings = await request(app).get('/api/settings').set('Cookie', bobCookie);
    expect(bobSettings.body.providers.find((p: { id: string }) => p.id === 'openai').connected).toBe(false);
    const bobTest = await request(app).post('/api/settings/keys/openai/test').set('Cookie', bobCookie);
    expect(bobTest.status).toBe(404);
    const bobDelete = await request(app).delete('/api/settings/keys/openai').set('Cookie', bobCookie);
    expect(bobDelete.body.deleted).toBe(false);

    // Alice's key is still connected
    const aliceStill = await request(app).get('/api/settings').set('Cookie', aliceCookie);
    expect(aliceStill.body.providers.find((p: { id: string }) => p.id === 'openai').connected).toBe(true);
  });

  it('tests API key connections accurately and marks invalid credentials', async () => {
    const { app } = setup();
    const login = await request(app)
      .post('/api/auth/google/token')
      .send({ idToken: 'valid-alice-token-1234567890' });
    const cookie = login.headers['set-cookie'] as unknown as string[];

    // Valid key test
    await request(app)
      .put('/api/settings/keys/gemini')
      .set('Cookie', cookie)
      .send({ apiKey: 'AIzaSyValidTestKey123456' });
    const okTest = await request(app).post('/api/settings/keys/gemini/test').set('Cookie', cookie);
    expect(okTest.status).toBe(200);
    expect(okTest.body.ok).toBe(true);
    expect(okTest.body.status).toBe('connected');

    // Invalid key test marks status invalid
    await request(app)
      .put('/api/settings/keys/anthropic')
      .set('Cookie', cookie)
      .send({ apiKey: 'sk-ant-invalid-key-0000' });
    const failTest = await request(app).post('/api/settings/keys/anthropic/test').set('Cookie', cookie);
    expect(failTest.status).toBe(400);
    expect(failTest.body.ok).toBe(false);
    expect(failTest.body.status).toBe('invalid');
  });

  it('syncs defaultProvider & keys across logout/login, detects concurrent conflicts (409), and powers all 4 modes', async () => {
    const { app, capture } = setup();

    // Device 1 login
    const dev1 = await request(app)
      .post('/api/auth/google/token')
      .send({ idToken: 'valid-alice-token-1234567890' });
    const cookie1 = dev1.headers['set-cookie'] as unknown as string[];

    // Save keys for Gemini & OpenAI
    await request(app)
      .put('/api/settings/keys/gemini')
      .set('Cookie', cookie1)
      .send({ apiKey: 'AIzaSyGeminiKey12345678' });
    await request(app)
      .put('/api/settings/keys/openai')
      .set('Cookie', cookie1)
      .send({ apiKey: 'sk-OpenAIKey12345678901' });

    const beforePref = await request(app).get('/api/settings').set('Cookie', cookie1);
    const v = beforePref.body.settingsVersion as number;

    // Update default provider to openai with matching version
    const prefOk = await request(app)
      .patch('/api/settings/preferences')
      .set('Cookie', cookie1)
      .send({ defaultProvider: 'openai', expectedVersion: v });
    expect(prefOk.status).toBe(200);
    expect(prefOk.body.defaultProvider).toBe('openai');

    // Concurrent stale update returns 409 VERSION_CONFLICT
    const prefConflict = await request(app)
      .patch('/api/settings/preferences')
      .set('Cookie', cookie1)
      .send({ defaultProvider: 'anthropic', expectedVersion: v });
    expect(prefConflict.status).toBe(409);
    expect(prefConflict.body.error.code).toBe('VERSION_CONFLICT');
    expect(prefConflict.body.defaultProvider).toBe('openai');

    // Logout Device 1 and login on Device 2 -> settings persist!
    await request(app).post('/api/auth/logout').set('Cookie', cookie1);
    const dev2 = await request(app)
      .post('/api/auth/google/token')
      .send({ idToken: 'valid-alice-token-1234567890' });
    const cookie2 = dev2.headers['set-cookie'] as unknown as string[];

    const synced = await request(app).get('/api/settings').set('Cookie', cookie2);
    expect(synced.body.defaultProvider).toBe('openai');
    expect(synced.body.providers.find((p: { id: string }) => p.id === 'gemini').connected).toBe(true);
    expect(synced.body.providers.find((p: { id: string }) => p.id === 'openai').connected).toBe(true);

    // Solve across ALL 4 modes using synced default provider (openai) without passing header key!
    for (const mode of ['mcq', 'code', 'explanation', 'smart'] as StudyMode[]) {
      const solveRes = await request(app)
        .post('/api/solve')
        .set('Cookie', cookie2)
        .send({ mode, question: `Question for ${mode}` });
      expect(solveRes.status).toBe(200);
      expect(solveRes.body.provider).toBe('openai');
      expect(solveRes.body.accessMode).toBe('byok');
    }

    // Switch provider explicitly to gemini without re-entering credentials
    const switchRes = await request(app)
      .post('/api/solve')
      .set('Cookie', cookie2)
      .send({ mode: 'mcq', provider: 'gemini', question: 'Switch test' });
    expect(switchRes.status).toBe(200);
    expect(switchRes.body.provider).toBe('gemini');
    expect(capture.calls.at(-1)?.req.apiKey).toBe('AIzaSyGeminiKey12345678');
  });

  it('blocks cross-site cookie-authenticated mutations via CSRF Origin guard (403)', async () => {
    const { app } = setup();
    const login = await request(app)
      .post('/api/auth/google/token')
      .send({ idToken: 'valid-alice-token-1234567890' });
    const cookie = login.headers['set-cookie'] as unknown as string[];

    // Untrusted Origin must be rejected
    const csrfBlocked = await request(app)
      .put('/api/settings/keys/openai')
      .set('Cookie', cookie)
      .set('Origin', 'https://attacker.example')
      .send({ apiKey: 'sk-evil-csrf-attempt-1234' });
    expect(csrfBlocked.status).toBe(403);
    expect(csrfBlocked.body.error.code).toBe('CSRF_ORIGIN_DENIED');

    // Allowed Origin succeeds
    const allowed = await request(app)
      .put('/api/settings/keys/openai')
      .set('Cookie', cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ apiKey: 'sk-legit-origin-key-1234' });
    expect(allowed.status).toBe(200);
  });

  it('supports zero-downtime ENCRYPTION_MASTER_KEY rotation via previousEncryptionKeys', () => {
    const oldKey = crypto.randomBytes(32);
    const newKey = crypto.randomBytes(32);
    const encryptedWithOld = encryptSecret('sk-rotate-me-987654', oldKey);

    const rotated = decryptSecretWithFallback(encryptedWithOld, newKey, [oldKey]);
    expect(rotated.plaintext).toBe('sk-rotate-me-987654');
    expect(rotated.usedPreviousKey).toBe(true);
  });

  it('persists users, sessions, encrypted keys, and preferences across SQLite restarts', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ocryx-db-test-'));
    const dbFile = path.join(tmpDir, 'ocryx.sqlite');

    try {
      const db1 = new OcryxDatabase(dbFile);
      const { user } = db1.upsertGoogleUser({
        googleSub: 'sub-persist',
        email: 'persist@example.com',
        name: 'Persist User',
      });
      const session = db1.createSession(user.id, 60_000);
      const enc = encryptSecret('AIzaSyPersistKey123456', TEST_MASTER_KEY);
      db1.upsertUserApiKey(user.id, 'gemini', enc, maskApiKey('AIzaSyPersistKey123456'), 'connected');
      db1.updateDefaultProvider(user.id, 'gemini');
      db1.close();

      // Re-open fresh instance simulating process restart
      const db2 = new OcryxDatabase(dbFile);
      dbs.push(db2);
      const reloadedSession = db2.getSessionWithUser(session.rawToken);
      expect(reloadedSession?.user.email).toBe('persist@example.com');
      expect(reloadedSession?.user.defaultProvider).toBe('gemini');
      const reloadedKey = db2.getUserApiKey(user.id, 'gemini');
      expect(reloadedKey).not.toBeNull();
      expect(decryptSecret(reloadedKey!.encrypted, TEST_MASTER_KEY)).toBe('AIzaSyPersistKey123456');
    } finally {
      // cleanup best-effort after afterEach closes db2
      setTimeout(() => fs.rmSync(tmpDir, { recursive: true, force: true }), 50);
    }
  });
});
