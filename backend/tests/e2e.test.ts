import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { AppConfig } from '../src/config.js';
import { createProviderRegistry } from '../src/providers/index.js';
import type { StudyMode } from '../src/types.js';

function makeLiveLikeConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    port: 0,
    nodeEnv: 'production',
    corsOrigins: ['https://study-guide.example'],
    defaultProvider: 'gemini',
    aiRequestTimeoutMs: 5000,
    aiMaxOutputTokens: 512,
    rateLimitWindowMs: 60_000,
    rateLimitMaxRequests: 20,
    dailyRequestQuota: 100,
    maxQuestionChars: 12000,
    maxImageBytes: 4 * 1024 * 1024,
    allowByok: true,
    databasePath: ':memory:',
    encryptionMasterKey: Buffer.alloc(32, 9),
    previousEncryptionKeys: [],
    sessionTtlMs: 24 * 60 * 60 * 1000,
    frontendUrl: 'https://study-guide.example',
    google: {
      clientId: '',
      clientSecret: '',
      redirectUri: 'https://api.study-guide.example/api/auth/google/callback',
    },
    providers: {
      gemini: { apiKey: 'mock-gemini-key', defaultModel: 'gemini-2.5-flash' },
      anthropic: { apiKey: '', defaultModel: 'claude-sonnet-4-6' },
      openai: { apiKey: '', defaultModel: 'gpt-4o-mini' },
    },
    ...overrides,
  };
}

describe('OCRYX — End-to-End HTTP Acceptance (Mocked Upstream Provider)', () => {
  const servers: Array<{ close: (cb?: () => void) => void }> = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    while (servers.length > 0) {
      const srv = servers.pop();
      await new Promise<void>((resolve) => (srv ? srv.close(() => resolve()) : resolve()));
    }
  });

  async function startTestServer(config: AppConfig) {
    const { app } = createApp({ config, registry: createProviderRegistry() });
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    servers.push(server);
    const { port } = server.address() as AddressInfo;
    return `http://127.0.0.1:${port}`;
  }

  it('completes full HTTP flow across all 4 modes with no-store headers and strict production CORS', async () => {
    const modeAnswers: Record<StudyMode, string> = {
      mcq: 'B. Mitochondria',
      code: '```python\ndef add(a, b):\n    return a + b\n```',
      explanation: '### Steps\n1. Use `F = ma`.\n2. Multiply mass by acceleration.',
      smart: 'TYPE: mcq\nANSWER: B. Merge Sort',
    };

    const realFetch = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (url.startsWith('http://127.0.0.1:')) {
          return realFetch(input, init);
        }
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          systemInstruction?: { parts?: Array<{ text?: string }> };
        };
        const sys = body.systemInstruction?.parts?.[0]?.text ?? '';
        let answer = modeAnswers.mcq;
        if (sys.includes('coding') || sys.includes('software')) answer = modeAnswers.code;
        else if (sys.includes('step-by-step') || sys.includes('tutor')) answer = modeAnswers.explanation;
        else if (sys.includes('Classify') || sys.includes('TYPE:')) answer = modeAnswers.smart;

        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: answer }] } }],
            usageMetadata: { promptTokenCount: 24, candidatesTokenCount: 12 },
          }),
          { status: 200 }
        );
      })
    );

    const baseUrl = await startTestServer(makeLiveLikeConfig());

    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('cache-control')).toContain('no-store');
    const health = (await healthRes.json()) as {
      status: string;
      historyStored: boolean;
      aiConfigured: boolean;
    };
    expect(health.status).toBe('ok');
    expect(health.historyStored).toBe(false);
    expect(health.aiConfigured).toBe(true);

    // 2. Production CORS blocks unknown origin preflight
    const deniedCors = await fetch(`${baseUrl}/api/solve`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://evil.example',
        'Access-Control-Request-Method': 'POST',
      },
    });
    expect(deniedCors.status).toBe(403);

    // 3. Production CORS allows configured origin
    const allowedCors = await fetch(`${baseUrl}/api/solve`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://study-guide.example',
        'Access-Control-Request-Method': 'POST',
      },
    });
    expect(allowedCors.status).toBe(204);
    expect(allowedCors.headers.get('access-control-allow-origin')).toBe('https://study-guide.example');

    // 4. All 4 modes succeed over real HTTP with no-store & quota tracking
    for (const mode of ['mcq', 'code', 'explanation', 'smart'] as StudyMode[]) {
      const solveRes = await fetch(`${baseUrl}/api/solve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://study-guide.example',
        },
        body: JSON.stringify({ mode, question: `Sample prompt for ${mode}` }),
      });
      expect(solveRes.status).toBe(200);
      expect(solveRes.headers.get('cache-control')).toContain('no-store');
      expect(solveRes.headers.get('x-powered-by')).toBeNull();
      const payload = (await solveRes.json()) as {
        mode: string;
        answer: string;
        quota: { dailyUsed: number };
      };
      expect(payload.mode).toBe(mode);
      expect(payload.answer.length).toBeGreaterThan(0);
      expect(payload.quota.dailyUsed).toBeGreaterThan(0);
    }
  });
});
