import crypto from 'node:crypto';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { AppConfig } from '../src/config.js';
import { OcryxDatabase } from '../src/db.js';
import { MODE_SYSTEM_PROMPTS } from '../src/prompts.js';
import { createProviderRegistry } from '../src/providers/index.js';
import { AnthropicAdapter } from '../src/providers/anthropic.js';
import { GeminiAdapter } from '../src/providers/gemini.js';
import { OpenAIAdapter } from '../src/providers/openai.js';
import type { GoogleTokenVerifier } from '../src/routes/auth.js';
import { ProviderError } from '../src/providers/types.js';
import type { ProviderId, StudyMode } from '../src/types.js';

const PROVIDERS: ProviderId[] = ['gemini', 'openai', 'anthropic'];
const MODES: StudyMode[] = ['smart', 'explanation', 'mcq', 'code'];

const TEST_KEYS: Record<ProviderId, string> = {
  gemini: 'AIzaTestGeminiMatrixKey-1111',
  openai: 'sk-TestOpenAIMatrixKey-2222',
  anthropic: 'sk-ant-TestClaudeMatrixKey-3333',
};

const MODE_SAMPLE_QUESTIONS: Record<StudyMode, string> = {
  smart: 'What is the time complexity of binary search?',
  explanation: 'Explain Newton’s second law with an example.',
  mcq: 'Which planet is known as the Red Planet? A. Venus B. Mars C. Jupiter D. Saturn',
  code: 'Write a Python function to reverse a string.',
};

const MODE_SAMPLE_ANSWERS: Record<StudyMode, string> = {
  smart: 'Type: Programming\nBinary search runs in O(log n) time on a sorted array.',
  explanation: '### Core Concept\n`F = ma` relates force, mass, and acceleration.',
  mcq: 'B. Mars',
  code: '```python\ndef reverse_string(s: str) -> str:\n    return s[::-1]\n```',
};

function makeConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    port: 0,
    nodeEnv: 'test',
    corsOrigins: ['http://localhost:5173'],
    defaultProvider: 'gemini',
    aiRequestTimeoutMs: 5000,
    aiMaxOutputTokens: 512,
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
      clientSecret: 'test-secret',
      redirectUri: 'http://localhost:8787/api/auth/google/callback',
    },
    providers: {
      gemini: { apiKey: TEST_KEYS.gemini, defaultModel: 'gemini-2.5-flash' },
      openai: { apiKey: TEST_KEYS.openai, defaultModel: 'gpt-4o-mini' },
      anthropic: { apiKey: TEST_KEYS.anthropic, defaultModel: 'claude-sonnet-4-6' },
    },
    ...overrides,
  };
}

const mockVerifier: GoogleTokenVerifier = async (token) => {
  if (token === 'alice-phase1-token-123456') {
    return { googleSub: 'sub-alice-p1', email: 'alice-p1@example.com', name: 'Alice' };
  }
  if (token === 'bob-phase1-token-12345678') {
    return { googleSub: 'sub-bob-p1', email: 'bob-p1@example.com', name: 'Bob' };
  }
  throw new Error('Invalid token');
};

function makeProviderMockResponse(provider: ProviderId, answer: string): Response {
  if (provider === 'gemini') {
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: answer }] } }],
        usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 15 },
      }),
      { status: 200 }
    );
  }
  if (provider === 'openai') {
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: answer } }],
        usage: { prompt_tokens: 20, completion_tokens: 15 },
      }),
      { status: 200 }
    );
  }
  return new Response(
    JSON.stringify({
      content: [{ type: 'text', text: answer }],
      usage: { input_tokens: 20, output_tokens: 15 },
    }),
    { status: 200 }
  );
}

describe('OCRYX Phase 1 — 3-Provider × 4-Mode Matrix (Mocked Adapters)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  for (const provider of PROVIDERS) {
    for (const mode of MODES) {
      it(`routes ${provider} × ${mode} with exact system prompt, auth header, and no key leakage`, async () => {
        const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
        let capturedUrl = '';
        let capturedHeaders: Record<string, string> = {};
        let capturedBody: Record<string, unknown> = {};

        vi.stubGlobal(
          'fetch',
          vi.fn(async (url: string, init?: RequestInit) => {
            capturedUrl = url;
            capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
            capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
            return makeProviderMockResponse(provider, MODE_SAMPLE_ANSWERS[mode]);
          })
        );

        const { app } = createApp({ config: makeConfig(), registry: createProviderRegistry() });
        const res = await request(app)
          .post('/api/solve')
          .set('X-Client-Id', `matrix_${provider}_${mode}`)
          .send({
            provider,
            mode,
            question: MODE_SAMPLE_QUESTIONS[mode],
          });

        expect(res.status).toBe(200);
        expect(res.body.provider).toBe(provider);
        expect(res.body.mode).toBe(mode);
        expect(res.body.answer).toBe(MODE_SAMPLE_ANSWERS[mode]);
        if (mode === 'smart') {
          expect(res.body.detectedType).toBe('Programming');
        } else {
          expect(res.body.detectedType).toBeUndefined();
        }

        // Verify key never appears in URL, response body, or logs
        expect(capturedUrl).not.toContain(TEST_KEYS[provider]);
        expect(JSON.stringify(res.body)).not.toContain(TEST_KEYS[provider]);
        const logs = logSpy.mock.calls.map((c) => String(c[0])).join('\n');
        expect(logs).not.toContain(TEST_KEYS[provider]);

        // Verify provider-specific header & system prompt placement
        if (provider === 'gemini') {
          expect(capturedHeaders['x-goog-api-key']).toBe(TEST_KEYS.gemini);
          const sys = (capturedBody.systemInstruction as { parts: Array<{ text: string }> }).parts[0]?.text;
          expect(sys).toBe(MODE_SYSTEM_PROMPTS[mode]);
        } else if (provider === 'openai') {
          expect(capturedHeaders.Authorization).toBe(`Bearer ${TEST_KEYS.openai}`);
          const messages = capturedBody.messages as Array<{ role: string; content: string }>;
          expect(messages[0]).toEqual({ role: 'system', content: MODE_SYSTEM_PROMPTS[mode] });
          expect(messages[1]).toEqual({ role: 'user', content: MODE_SAMPLE_QUESTIONS[mode] });
        } else {
          expect(capturedHeaders['x-api-key']).toBe(TEST_KEYS.anthropic);
          expect(capturedHeaders['anthropic-version']).toBe('2023-06-01');
          expect(capturedBody.system).toBe(MODE_SYSTEM_PROMPTS[mode]);
        }
      });
    }
  }
});

describe('OCRYX Phase 1 — Malformed Payloads & No Silent Fallback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('returns 502 PROVIDER_MALFORMED_RESPONSE for structurally invalid 200 OK JSON across all 3 adapters', async () => {
    const cases: Array<{
      adapter: GeminiAdapter | OpenAIAdapter | AnthropicAdapter;
      model: string;
      payloads: unknown[];
    }> = [
      {
        adapter: new GeminiAdapter(),
        model: 'gemini-2.5-flash',
        payloads: [
          null,
          'oops',
          { candidates: 'not-an-array' },
          { candidates: [{ content: { parts: 'not-an-array' } }] },
        ],
      },
      {
        adapter: new OpenAIAdapter(),
        model: 'gpt-4o-mini',
        payloads: [
          null,
          'oops',
          { choices: 'not-an-array' },
          { choices: [{ message: { content: { nested: true } } }] },
        ],
      },
      {
        adapter: new AnthropicAdapter(),
        model: 'claude-sonnet-4-6',
        payloads: [null, 'oops', { content: 'not-an-array' }],
      },
    ];

    for (const { adapter, model, payloads } of cases) {
      for (const payload of payloads) {
        vi.stubGlobal(
          'fetch',
          vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 }))
        );
        await expect(
          adapter.generate({
            systemPrompt: 'sys',
            userPrompt: 'q',
            model,
            apiKey: 'test-key-1234',
            maxOutputTokens: 120,
            timeoutMs: 2000,
          })
        ).rejects.toMatchObject({
          code: 'PROVIDER_MALFORMED_RESPONSE',
          statusCode: 502,
        });
      }
    }
  });

  it('handles null JSON error bodies without crashing across all 3 adapters', async () => {
    const adapters = [
      { adapter: new GeminiAdapter(), model: 'gemini-2.5-flash' },
      { adapter: new OpenAIAdapter(), model: 'gpt-4o-mini' },
      { adapter: new AnthropicAdapter(), model: 'claude-sonnet-4-6' },
    ];

    for (const { adapter, model } of adapters) {
      vi.stubGlobal('fetch', vi.fn(async () => new Response('null', { status: 429 })));
      await expect(
        adapter.generate({
          systemPrompt: 'sys',
          userPrompt: 'q',
          model,
          apiKey: 'test-key-1234',
          maxOutputTokens: 120,
          timeoutMs: 2000,
        })
      ).rejects.toMatchObject({
        code: 'PROVIDER_HTTP_ERROR',
        statusCode: 429,
      });
    }
  });

  it('does NOT silently fall back to another provider when the selected provider fails', async () => {
    const registry = createProviderRegistry();
    const gemSpy = vi.spyOn(registry.gemini, 'generate').mockRejectedValue(
      new ProviderError('gemini', 'PROVIDER_HTTP_ERROR', 'Gemini API error (429 / RESOURCE_EXHAUSTED).', 429)
    );
    const oaiSpy = vi.spyOn(registry.openai, 'generate');
    const antSpy = vi.spyOn(registry.anthropic, 'generate');

    const { app } = createApp({ config: makeConfig(), registry });
    const res = await request(app)
      .post('/api/solve')
      .send({ provider: 'gemini', mode: 'smart', question: 'Test no fallback' });

    expect(res.status).toBe(429);
    expect(res.body.error.provider).toBe('gemini');
    expect(gemSpy).toHaveBeenCalledTimes(1);
    expect(oaiSpy).not.toHaveBeenCalled();
    expect(antSpy).not.toHaveBeenCalled();
  });
});

describe('OCRYX Phase 1 — Key Rotation & Transient Test Errors', () => {
  const dbs: OcryxDatabase[] = [];

  afterEach(() => {
    vi.restoreAllMocks();
    while (dbs.length > 0) dbs.pop()?.close();
  });

  it('replaces an existing key cleanly and preserves connected status on transient test failures', async () => {
    const db = new OcryxDatabase(':memory:');
    dbs.push(db);
    const seenKeys: string[] = [];
    let nextError: ProviderError | null = null;

    const registry = createProviderRegistry();
    vi.spyOn(registry.openai, 'generate').mockImplementation(async (req) => {
      seenKeys.push(req.apiKey);
      if (nextError) throw nextError;
      return { answer: 'OK', provider: 'openai', model: req.model };
    });

    const { app } = createApp({
      config: makeConfig({
        providers: {
          gemini: { apiKey: '', defaultModel: 'gemini-2.5-flash' },
          openai: { apiKey: '', defaultModel: 'gpt-4o-mini' },
          anthropic: { apiKey: '', defaultModel: 'claude-sonnet-4-6' },
        },
      }),
      db,
      registry,
      googleVerifier: mockVerifier,
    });

    const login = await request(app)
      .post('/api/auth/google/token')
      .send({ idToken: 'alice-phase1-token-123456' });
    const cookie = login.headers['set-cookie'] as unknown as string[];

    // Save initial key
    const save1 = await request(app)
      .put('/api/settings/keys/openai')
      .set('Cookie', cookie)
      .send({ apiKey: 'sk-old-key-11111111' });
    expect(save1.body.keyHint).toBe('••••1111');

    // Replace/rotate key
    const save2 = await request(app)
      .put('/api/settings/keys/openai')
      .set('Cookie', cookie)
      .send({ apiKey: 'sk-new-key-99999999' });
    expect(save2.body.keyHint).toBe('••••9999');

    // Solve uses ONLY the rotated key
    const solveRes = await request(app)
      .post('/api/solve')
      .set('Cookie', cookie)
      .send({ provider: 'openai', mode: 'code', question: 'print 1' });
    expect(solveRes.status).toBe(200);
    expect(seenKeys.at(-1)).toBe('sk-new-key-99999999');

    // Transient 429 during key test must NOT falsely mark key as invalid
    nextError = new ProviderError('openai', 'PROVIDER_HTTP_ERROR', 'Rate limited', 429);
    const transientTest = await request(app)
      .post('/api/settings/keys/openai/test')
      .set('Cookie', cookie);
    expect(transientTest.status).toBe(502);
    expect(transientTest.body.status).toBe('connected');

    // 401 auth failure DOES mark key as invalid
    nextError = new ProviderError('openai', 'PROVIDER_HTTP_ERROR', 'Invalid key', 401);
    const invalidTest = await request(app)
      .post('/api/settings/keys/openai/test')
      .set('Cookie', cookie);
    expect(invalidTest.status).toBe(400);
    expect(invalidTest.body.status).toBe('invalid');
  });
});
