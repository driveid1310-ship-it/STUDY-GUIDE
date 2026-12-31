import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import type { AppConfig } from '../src/config.js';
import { logger } from '../src/logger.js';
import { UsageLimiter } from '../src/middleware/rateLimit.js';
import { buildUserPrompt, extractDetectedType, MODE_SYSTEM_PROMPTS } from '../src/prompts.js';
import { AnthropicAdapter } from '../src/providers/anthropic.js';
import { GeminiAdapter } from '../src/providers/gemini.js';
import { OpenAIAdapter } from '../src/providers/openai.js';
import type { ProviderRegistry } from '../src/providers/index.js';
import { ProviderError } from '../src/providers/types.js';

function makeTestConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    port: 0,
    nodeEnv: 'test',
    corsOrigins: ['http://localhost:5173'],
    defaultProvider: 'gemini',
    aiRequestTimeoutMs: 5000,
    aiMaxOutputTokens: 800,
    rateLimitWindowMs: 60000,
    rateLimitMaxRequests: 5,
    dailyRequestQuota: 10,
    maxQuestionChars: 2000,
    maxImageBytes: 1024 * 1024,
    allowByok: true,
    databasePath: ':memory:',
    encryptionMasterKey: Buffer.alloc(32, 7),
    previousEncryptionKeys: [],
    sessionTtlMs: 24 * 60 * 60 * 1000,
    frontendUrl: 'http://localhost:5173',
    google: {
      clientId: '',
      clientSecret: '',
      redirectUri: 'http://localhost:8787/api/auth/google/callback',
    },
    providers: {
      gemini: { apiKey: 'test-gemini-key', defaultModel: 'gemini-2.5-flash' },
      anthropic: { apiKey: '', defaultModel: 'claude-sonnet-4-6' },
      openai: { apiKey: '', defaultModel: 'gpt-4o-mini' },
    },
    ...overrides,
  };
}

function makeMockRegistry(answer = 'B. Mitochondria'): ProviderRegistry {
  const mk = (id: 'gemini' | 'anthropic' | 'openai', label: string) => ({
    id,
    label,
    supportsImages: true,
    generate: vi.fn(async (req) => ({
      answer,
      provider: id,
      model: req.model,
      usage: { inputTokens: 12, outputTokens: 6 },
    })),
  });
  return {
    gemini: mk('gemini', 'Google Gemini'),
    anthropic: mk('anthropic', 'Anthropic Claude'),
    openai: mk('openai', 'OpenAI'),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('OCRYX Backend — Health & Providers', () => {
  it('returns health status with no-history guarantee and cache-control headers', async () => {
    const { app } = createApp({ config: makeTestConfig(), registry: makeMockRegistry() });
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('ocryx-api');
    expect(res.body.historyStored).toBe(false);
    expect(res.body.aiConfigured).toBe(true);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.body.providers).toHaveLength(3);
  });

  it('lists providers without ever exposing API keys', async () => {
    const { app } = createApp({ config: makeTestConfig(), registry: makeMockRegistry() });
    const res = await request(app).get('/api/providers');

    expect(res.status).toBe(200);
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('test-gemini-key');
    expect(res.body.providers.find((p: { id: string }) => p.id === 'gemini').configured).toBe(true);
    expect(res.body.providers.find((p: { id: string }) => p.id === 'anthropic').configured).toBe(false);
  });
});

describe('OCRYX Backend — Validation & Mode Routing', () => {
  it('rejects empty question without an image', async () => {
    const { app } = createApp({ config: makeTestConfig(), registry: makeMockRegistry() });
    const res = await request(app).post('/api/solve').send({ mode: 'mcq', question: '   ' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects unsupported mode', async () => {
    const { app } = createApp({ config: makeTestConfig(), registry: makeMockRegistry() });
    const res = await request(app)
      .post('/api/solve')
      .send({ mode: 'answer-key', question: 'What is DNA?' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects unsupported image MIME types', async () => {
    const { app } = createApp({ config: makeTestConfig(), registry: makeMockRegistry() });
    const res = await request(app)
      .post('/api/solve')
      .send({
        mode: 'mcq',
        question: 'Solve this',
        image: { mimeType: 'image/svg+xml', data: 'a'.repeat(40) },
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('routes all 4 modes to the configured AI provider with distinct system prompts', async () => {
    const registry = makeMockRegistry('Type: Science\nB. Mitochondria');
    const { app } = createApp({ config: makeTestConfig(), registry });

    for (const mode of ['mcq', 'code', 'explanation', 'smart'] as const) {
      const res = await request(app)
        .post('/api/solve')
        .set('X-Client-Id', 'test_client_001')
        .send({ mode, question: 'Which organelle is the powerhouse of the cell?' });

      expect(res.status).toBe(200);
      expect(res.body.mode).toBe(mode);
      expect(res.body.accessMode).toBe('owner-funded');
      expect(res.body.provider).toBe('gemini');
      if (mode === 'smart') {
        expect(res.body.detectedType).toBe('Science');
      }
    }

    expect(registry.gemini.generate).toHaveBeenCalledTimes(4);
    expect(MODE_SYSTEM_PROMPTS.mcq).toContain('MCQ ONLY');
    expect(MODE_SYSTEM_PROMPTS.code).toContain('CODE mode');
    expect(MODE_SYSTEM_PROMPTS.explanation).toContain('EXPLANATION mode');
    expect(MODE_SYSTEM_PROMPTS.smart).toContain('SMART mode');
    expect(buildUserPrompt('', true, 'mcq')).toContain('multiple-choice question');
    expect(extractDetectedType('Type: Programming\n```python\nprint(1)\n```', 'smart')).toBe(
      'Programming'
    );
  });

  it('accepts image-only requests with valid base64 PNG', async () => {
    const registry = makeMockRegistry('C. 42');
    const { app } = createApp({ config: makeTestConfig(), registry });
    const fakePngBase64 = Buffer.from('fake-png-bytes-for-unit-test').toString('base64');

    const res = await request(app)
      .post('/api/solve')
      .send({
        mode: 'mcq',
        question: '',
        image: { mimeType: 'image/png', data: fakePngBase64 },
      });

    expect(res.status).toBe(200);
    expect(res.body.answer).toBe('C. 42');
  });
});

describe('OCRYX Backend — BYOK & Unconfigured Providers', () => {
  it('returns 503 when server key is missing and no BYOK key is supplied', async () => {
    const { app } = createApp({ config: makeTestConfig(), registry: makeMockRegistry() });
    const res = await request(app)
      .post('/api/solve')
      .send({ mode: 'code', provider: 'anthropic', question: 'Write quicksort in Python' });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('PROVIDER_NOT_CONFIGURED');
  });

  it('supports BYOK via x-provider-api-key header without exposing the key', async () => {
    const registry = makeMockRegistry('```python\nprint("hi")\n```');
    const { app } = createApp({ config: makeTestConfig(), registry });
    const res = await request(app)
      .post('/api/solve')
      .set('X-Provider-Api-Key', 'sk-ant-test-byok-key-12345')
      .send({ mode: 'code', provider: 'anthropic', question: 'Print hi' });

    expect(res.status).toBe(200);
    expect(res.body.accessMode).toBe('byok');
    expect(JSON.stringify(res.body)).not.toContain('sk-ant-test-byok-key-12345');
  });
});

describe('OCRYX Backend — Rate Limiting & Daily Quota', () => {
  it('enforces per-window rate limits and returns Retry-After', async () => {
    const limiter = new UsageLimiter(60000, 2, 10);
    const { app } = createApp({
      config: makeTestConfig(),
      registry: makeMockRegistry(),
      limiter,
    });

    const r1 = await request(app).post('/api/solve').set('X-Client-Id', 'client_rl_01').send({
      mode: 'mcq',
      question: 'Q1',
    });
    const r2 = await request(app).post('/api/solve').set('X-Client-Id', 'client_rl_01').send({
      mode: 'mcq',
      question: 'Q2',
    });
    const r3 = await request(app).post('/api/solve').set('X-Client-Id', 'client_rl_01').send({
      mode: 'mcq',
      question: 'Q3',
    });

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(r3.headers['retry-after']).toBeDefined();

    const usage = await request(app).get('/api/usage').set('X-Client-Id', 'client_rl_01');
    expect(usage.status).toBe(200);
    expect(usage.body.quota.dailyUsed).toBe(2);
    expect(usage.body.quota.remaining).toBe(8);
  });

  it('enforces daily quota independently of window limit', async () => {
    const limiter = new UsageLimiter(10, 100, 1);
    const { app } = createApp({
      config: makeTestConfig(),
      registry: makeMockRegistry(),
      limiter,
    });

    const r1 = await request(app).post('/api/solve').set('X-Client-Id', 'client_dq_01').send({
      mode: 'mcq',
      question: 'Q1',
    });
    const r2 = await request(app).post('/api/solve').set('X-Client-Id', 'client_dq_01').send({
      mode: 'mcq',
      question: 'Q2',
    });

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(429);
    expect(r2.body.error.code).toBe('DAILY_QUOTA_EXCEEDED');
  });
});

describe('OCRYX Backend — Privacy Logger', () => {
  it('redacts forbidden content and secret keys from logs', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    logger.info('test_event', {
      question: 'SUPER SECRET QUESTION',
      answer: 'SUPER SECRET ANSWER',
      apiKey: 'sk-secret-key',
      mode: 'mcq',
    });

    expect(spy).toHaveBeenCalledOnce();
    const logged = spy.mock.calls[0]?.[0] as string;
    expect(logged).not.toContain('SUPER SECRET QUESTION');
    expect(logged).not.toContain('SUPER SECRET ANSWER');
    expect(logged).not.toContain('sk-secret-key');
    expect(logged).toContain('[REDACTED]');
    expect(logged).toContain('"mode":"mcq"');
  });
});

describe('OCRYX Backend — Provider Adapters (Mocked Fetch)', () => {
  it('GeminiAdapter calls official generateContent endpoint with x-goog-api-key header', async () => {
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent'
      );
      expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('gem-test');
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'B. Mitochondria' }] } }],
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 4 },
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const adapter = new GeminiAdapter();
    const result = await adapter.generate({
      systemPrompt: 'sys',
      userPrompt: 'q',
      model: 'gemini-2.5-flash',
      apiKey: 'gem-test',
      maxOutputTokens: 200,
      timeoutMs: 2000,
    });
    expect(result.answer).toBe('B. Mitochondria');
    expect(result.usage?.inputTokens).toBe(10);
  });

  it('AnthropicAdapter calls official /v1/messages endpoint', async () => {
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe('https://api.anthropic.com/v1/messages');
      expect((init.headers as Record<string, string>)['x-api-key']).toBe('ant-test');
      return new Response(
        JSON.stringify({
          content: [{ type: 'text', text: 'A. ATP' }],
          usage: { input_tokens: 15, output_tokens: 3 },
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const adapter = new AnthropicAdapter();
    const result = await adapter.generate({
      systemPrompt: 'sys',
      userPrompt: 'q',
      model: 'claude-sonnet-4-6',
      apiKey: 'ant-test',
      maxOutputTokens: 200,
      timeoutMs: 2000,
    });
    expect(result.answer).toBe('A. ATP');
  });

  it('OpenAIAdapter handles provider errors and returns typed ProviderError', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ error: { code: 'invalid_api_key' } }), { status: 401 })
    );
    vi.stubGlobal('fetch', fetchMock);

    const adapter = new OpenAIAdapter();
    await expect(
      adapter.generate({
        systemPrompt: 'sys',
        userPrompt: 'q',
        model: 'gpt-4o-mini',
        apiKey: 'bad-key',
        maxOutputTokens: 200,
        timeoutMs: 2000,
      })
    ).rejects.toBeInstanceOf(ProviderError);
  });

  it('surfaces ProviderError via error handler without leaking stack trace', async () => {
    const registry = makeMockRegistry();
    registry.gemini.generate = vi.fn(async () => {
      throw new ProviderError('gemini', 'PROVIDER_TIMEOUT', 'Request timed out.', 504);
    });
    const { app } = createApp({ config: makeTestConfig(), registry });
    const res = await request(app).post('/api/solve').send({ mode: 'mcq', question: 'Test' });

    expect(res.status).toBe(504);
    expect(res.body.error.code).toBe('PROVIDER_TIMEOUT');
    expect(res.body.stack).toBeUndefined();
  });

  it('returns 502 PROVIDER_MALFORMED_RESPONSE when provider sends non-JSON 200 OK body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>bad gateway</html>', { status: 200 }))
    );

    const adapters = [
      { adapter: new GeminiAdapter(), model: 'gemini-2.5-flash' },
      { adapter: new AnthropicAdapter(), model: 'claude-sonnet-4-6' },
      { adapter: new OpenAIAdapter(), model: 'gpt-4o-mini' },
    ];

    for (const { adapter, model } of adapters) {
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
  });

  it('maps HTTP 401/403 -> 401, 429 -> 429, and 503 outage -> 502 across all 3 adapters', async () => {
    const adapters = [
      { adapter: new GeminiAdapter(), model: 'gemini-2.5-flash' },
      { adapter: new AnthropicAdapter(), model: 'claude-sonnet-4-6' },
      { adapter: new OpenAIAdapter(), model: 'gpt-4o-mini' },
    ];

    const cases = [
      { upstream: 401, expected: 401 },
      { upstream: 403, expected: 401 },
      { upstream: 429, expected: 429 },
      { upstream: 503, expected: 502 },
    ];

    for (const { adapter, model } of adapters) {
      for (const { upstream, expected } of cases) {
        vi.stubGlobal(
          'fetch',
          vi.fn(async () => new Response(JSON.stringify({ error: { message: 'secret-detail' } }), { status: upstream }))
        );
        await expect(
          adapter.generate({
            systemPrompt: 'sys',
            userPrompt: 'q',
            model,
            apiKey: 'super-secret-api-key',
            maxOutputTokens: 120,
            timeoutMs: 2000,
          })
        ).rejects.toMatchObject({
          code: 'PROVIDER_HTTP_ERROR',
          statusCode: expected,
        });
      }
    }
  });

  it('returns 502 PROVIDER_EMPTY_RESPONSE when providers return blank output', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ candidates: [] }), { status: 200 }))
    );
    await expect(
      new GeminiAdapter().generate({
        systemPrompt: 'sys',
        userPrompt: 'q',
        model: 'gemini-2.5-flash',
        apiKey: 'test-key-1234',
        maxOutputTokens: 120,
        timeoutMs: 2000,
      })
    ).rejects.toMatchObject({ code: 'PROVIDER_EMPTY_RESPONSE', statusCode: 502 });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ content: [] }), { status: 200 }))
    );
    await expect(
      new AnthropicAdapter().generate({
        systemPrompt: 'sys',
        userPrompt: 'q',
        model: 'claude-sonnet-4-6',
        apiKey: 'test-key-1234',
        maxOutputTokens: 120,
        timeoutMs: 2000,
      })
    ).rejects.toMatchObject({ code: 'PROVIDER_EMPTY_RESPONSE', statusCode: 502 });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: '   ' } }] }), { status: 200 }))
    );
    await expect(
      new OpenAIAdapter().generate({
        systemPrompt: 'sys',
        userPrompt: 'q',
        model: 'gpt-4o-mini',
        apiKey: 'test-key-1234',
        maxOutputTokens: 120,
        timeoutMs: 2000,
      })
    ).rejects.toMatchObject({ code: 'PROVIDER_EMPTY_RESPONSE', statusCode: 502 });
  });

  it('maps network errors cleanly to 502 PROVIDER_NETWORK_ERROR', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('fetch failed');
      })
    );
    await expect(
      new GeminiAdapter().generate({
        systemPrompt: 'sys',
        userPrompt: 'q',
        model: 'gemini-2.5-flash',
        apiKey: 'test-key-1234',
        maxOutputTokens: 120,
        timeoutMs: 2000,
      })
    ).rejects.toMatchObject({ code: 'PROVIDER_NETWORK_ERROR', statusCode: 502 });
  });

  it('propagates client AbortSignal immediately as 499 CLIENT_ABORTED', async () => {
    const controller = new AbortController();
    controller.abort();

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      new GeminiAdapter().generate({
        systemPrompt: 'sys',
        userPrompt: 'q',
        model: 'gemini-2.5-flash',
        apiKey: 'test-key-1234',
        maxOutputTokens: 120,
        timeoutMs: 5000,
        signal: controller.signal,
      })
    ).rejects.toMatchObject({ code: 'CLIENT_ABORTED', statusCode: 499 });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('handles provider timeouts cleanly as 504 PROVIDER_TIMEOUT', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => {
              const err = new Error('The operation was aborted.');
              err.name = 'AbortError';
              reject(err);
            });
          })
      )
    );

    await expect(
      new OpenAIAdapter().generate({
        systemPrompt: 'sys',
        userPrompt: 'q',
        model: 'gpt-4o-mini',
        apiKey: 'test-key-1234',
        maxOutputTokens: 120,
        timeoutMs: 25,
      })
    ).rejects.toMatchObject({ code: 'PROVIDER_TIMEOUT', statusCode: 504 });
  });
});
