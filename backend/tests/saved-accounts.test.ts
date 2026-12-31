import crypto from 'node:crypto';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { AppConfig } from '../src/config.js';
import { OcryxDatabase } from '../src/db.js';
import type { ProviderRegistry } from '../src/providers/index.js';
import type { GoogleTokenVerifier } from '../src/routes/auth.js';
import type { ProviderId, ProviderRequest } from '../src/types.js';

function makeConfig(): AppConfig {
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
    encryptionMasterKey: crypto.randomBytes(32),
    previousEncryptionKeys: [],
    sessionTtlMs: 24 * 60 * 60 * 1000,
    frontendUrl: 'http://localhost:5173',
    google: {
      clientId: 'test-client.apps.googleusercontent.com',
      clientSecret: 'test-secret',
      redirectUri: 'http://localhost:8787/api/auth/google/callback',
    },
    providers: {
      gemini: { apiKey: '', defaultModel: 'gemini-2.5-flash' },
      anthropic: { apiKey: '', defaultModel: 'claude-sonnet-4-6' },
      openai: { apiKey: '', defaultModel: 'gpt-4o-mini' },
    },
  };
}

const verifier: GoogleTokenVerifier = async (token) => {
  if (token === 'alice-id-token-1234567890') {
    return { googleSub: 'sub-alice', email: 'alice@example.com', name: 'Alice' };
  }
  if (token === 'bob-id-token-1234567890') {
    return { googleSub: 'sub-bob', email: 'bob@example.com', name: 'Bob' };
  }
  throw new Error('Invalid');
};

function mergeCookies(existing: string[], setCookies: string[]): string[] {
  const map = new Map<string, string>();
  for (const c of [...existing, ...setCookies]) {
    const pair = c.split(';')[0] ?? '';
    const eq = pair.indexOf('=');
    if (eq > 0) map.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
  return Array.from(map.entries()).map(([k, v]) => `${k}=${v}`);
}

describe('OCRYX — Saved Google Accounts & Switching', () => {
  const dbs: OcryxDatabase[] = [];

  afterEach(() => {
    vi.restoreAllMocks();
    while (dbs.length > 0) dbs.pop()?.close();
  });

  it('switches between saved accounts without mixing keys, blocks unauthorized switch, and preserves server data on device remove', async () => {
    const db = new OcryxDatabase(':memory:');
    dbs.push(db);
    const seenKeys: Array<{ provider: ProviderId; apiKey: string }> = [];
    const mk = (id: ProviderId, label: string) => ({
      id,
      label,
      supportsImages: true,
      generate: vi.fn(async (req: ProviderRequest) => {
        seenKeys.push({ provider: id, apiKey: req.apiKey });
        return { answer: 'ok', provider: id, model: req.model };
      }),
    });
    const registry: ProviderRegistry = {
      gemini: mk('gemini', 'Google Gemini'),
      openai: mk('openai', 'OpenAI'),
      anthropic: mk('anthropic', 'Anthropic Claude'),
    };

    const { app } = createApp({ config: makeConfig(), db, registry, googleVerifier: verifier });
    let jar: string[] = [];

    // 1. Sign in Alice & save Gemini key
    const rAlice = await request(app)
      .post('/api/auth/google/token')
      .send({ idToken: 'alice-id-token-1234567890' });
    jar = mergeCookies(jar, rAlice.headers['set-cookie'] as unknown as string[]);
    const aliceId = rAlice.body.user.id as string;

    await request(app)
      .put('/api/settings/keys/gemini')
      .set('Cookie', jar)
      .send({ apiKey: 'AIzaAliceOnlyKey123456' });

    // 2. Sign in Bob on same device & save OpenAI key + set default openai
    const rBob = await request(app)
      .post('/api/auth/google/token')
      .set('Cookie', jar)
      .send({ idToken: 'bob-id-token-1234567890' });
    jar = mergeCookies(jar, rBob.headers['set-cookie'] as unknown as string[]);
    const bobId = rBob.body.user.id as string;

    await request(app)
      .put('/api/settings/keys/openai')
      .set('Cookie', jar)
      .send({ apiKey: 'sk-BobOnlyKey123456789' });
    await request(app)
      .patch('/api/settings/preferences')
      .set('Cookie', jar)
      .send({ defaultProvider: 'openai' });

    // 3. List saved accounts (must not leak raw keys or tokens)
    const listRes = await request(app).get('/api/auth/accounts').set('Cookie', jar);
    expect(listRes.status).toBe(200);
    expect(listRes.body.accounts).toHaveLength(2);
    expect(listRes.body.activeUserId).toBe(bobId);
    expect(JSON.stringify(listRes.body)).not.toContain('AIzaAliceOnlyKey');
    expect(JSON.stringify(listRes.body)).not.toContain('sk-BobOnlyKey');

    // 4. Solve as Bob -> uses Bob's OpenAI key
    await request(app).post('/api/solve').set('Cookie', jar).send({ mode: 'mcq', question: 'Q1' });
    expect(seenKeys.at(-1)).toEqual({ provider: 'openai', apiKey: 'sk-BobOnlyKey123456789' });

    // 5. Switch to Alice -> uses Alice's Gemini key
    const swAlice = await request(app)
      .post('/api/auth/switch')
      .set('Cookie', jar)
      .send({ userId: aliceId });
    expect(swAlice.status).toBe(200);
    jar = mergeCookies(jar, swAlice.headers['set-cookie'] as unknown as string[]);

    await request(app).post('/api/solve').set('Cookie', jar).send({ mode: 'mcq', question: 'Q2' });
    expect(seenKeys.at(-1)).toEqual({ provider: 'gemini', apiKey: 'AIzaAliceOnlyKey123456' });

    // 6. Unauthorized switch to unknown userId rejected
    const badSwitch = await request(app)
      .post('/api/auth/switch')
      .set('Cookie', jar)
      .send({ userId: 'stranger-id-0000' });
    expect(badSwitch.status).toBe(403);

    // 7. Remove Bob from device -> server account & encrypted key STILL exist!
    const rmBob = await request(app)
      .post('/api/auth/accounts/remove')
      .set('Cookie', jar)
      .send({ userId: bobId });
    expect(rmBob.status).toBe(200);
    expect(rmBob.body.accounts).toHaveLength(1);
    expect(db.getUserById(bobId)).not.toBeNull();
    expect(db.getUserApiKey(bobId, 'openai')).not.toBeNull();
  });

  it('refreshes /api/settings strictly for the active account after switching', async () => {
    const db = new OcryxDatabase(':memory:');
    dbs.push(db);
    const mk = (id: ProviderId, label: string) => ({
      id,
      label,
      supportsImages: true,
      generate: vi.fn(async (req: ProviderRequest) => ({
        answer: 'ok',
        provider: id,
        model: req.model,
      })),
    });
    const registry: ProviderRegistry = {
      gemini: mk('gemini', 'Google Gemini'),
      openai: mk('openai', 'OpenAI'),
      anthropic: mk('anthropic', 'Anthropic Claude'),
    };

    const { app } = createApp({ config: makeConfig(), db, registry, googleVerifier: verifier });
    let jar: string[] = [];

    const rAlice = await request(app)
      .post('/api/auth/google/token')
      .send({ idToken: 'alice-id-token-1234567890' });
    jar = mergeCookies(jar, rAlice.headers['set-cookie'] as unknown as string[]);
    const aliceId = rAlice.body.user.id as string;

    await request(app)
      .put('/api/settings/keys/anthropic')
      .set('Cookie', jar)
      .send({ apiKey: 'sk-ant-AliceKey1111' });

    const rBob = await request(app)
      .post('/api/auth/google/token')
      .set('Cookie', jar)
      .send({ idToken: 'bob-id-token-1234567890' });
    jar = mergeCookies(jar, rBob.headers['set-cookie'] as unknown as string[]);

    const bobSettings = await request(app).get('/api/settings').set('Cookie', jar);
    const bobAnthropic = bobSettings.body.providers.find((p: { id: string }) => p.id === 'anthropic');
    expect(bobAnthropic.connected).toBe(false);
    expect(bobAnthropic.keyHint).toBeNull();

    const sw = await request(app).post('/api/auth/switch').set('Cookie', jar).send({ userId: aliceId });
    expect(sw.status).toBe(200);
    jar = mergeCookies(jar, (sw.headers['set-cookie'] as unknown as string[]) ?? []);

    const aliceSettings = await request(app).get('/api/settings').set('Cookie', jar);
    const aliceAnthropic = aliceSettings.body.providers.find((p: { id: string }) => p.id === 'anthropic');
    expect(aliceAnthropic.connected).toBe(true);
    expect(aliceAnthropic.keyHint).toBe('••••1111');
  });
});
