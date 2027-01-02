import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError, solveQuestion } from '../src/shared/api';
import { getDefaultPreferences, sanitizePreferencePatch } from '../src/shared/storage';
import type { ProviderId, StudyMode } from '../src/shared/types';

const PROVIDERS: ProviderId[] = ['gemini', 'openai', 'anthropic'];
const MODES: StudyMode[] = ['smart', 'explanation', 'mcq', 'code'];

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('OCRYX Extension Phase 3 — 3-Provider × 4-Mode Matrix (Mocked)', () => {
  for (const provider of PROVIDERS) {
    for (const mode of MODES) {
      it(`forwards ${provider} × ${mode} cleanly to /api/solve with Bearer auth and no-store`, async () => {
        const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
          expect(url).toBe('http://localhost:8787/api/solve');
          expect(init?.cache).toBe('no-store');
          const headers = init?.headers as Record<string, string>;
          expect(headers.Authorization).toBe('Bearer ext-session-token-123456');
          expect(headers['X-Provider-Api-Key']).toBeUndefined();
          const body = JSON.parse(String(init?.body ?? '{}'));
          expect(body.provider).toBe(provider);
          expect(body.mode).toBe(mode);
          return new Response(
            JSON.stringify({
              answer: `ok:${provider}:${mode}`,
              mode,
              provider,
              model: 'mock-model',
              accessMode: 'byok',
            }),
            { status: 200 }
          );
        });
        vi.stubGlobal('fetch', fetchMock);

        const prefs = {
          ...getDefaultPreferences(),
          authToken: 'ext-session-token-123456',
          provider,
        };
        const res = await solveQuestion(prefs, { mode, question: `Test ${mode}` });
        expect(res.provider).toBe(provider);
        expect(res.mode).toBe(mode);
        expect(res.answer).toBe(`ok:${provider}:${mode}`);
      });
    }
  }
});

describe('OCRYX Extension Phase 3 — Errors, Cancellation & No Fallback', () => {
  it('surfaces 401, 429, and 503 API errors cleanly without silent provider fallback', async () => {
    const cases = [
      { status: 401, code: 'PROVIDER_HTTP_ERROR', msg: 'Invalid API key' },
      { status: 429, code: 'RATE_LIMIT_EXCEEDED', msg: 'Too many requests' },
      { status: 503, code: 'PROVIDER_NOT_CONFIGURED', msg: 'Provider not configured' },
    ];

    for (const c of cases) {
      const fetchMock = vi.fn(async () =>
        new Response(JSON.stringify({ error: { code: c.code, message: c.msg } }), { status: c.status })
      );
      vi.stubGlobal('fetch', fetchMock);

      await expect(
        solveQuestion(getDefaultPreferences(), { mode: 'smart', provider: 'anthropic', question: 'Hi' })
      ).rejects.toMatchObject({
        name: 'ApiClientError',
        code: c.code,
        message: c.msg,
        status: c.status,
      });

      // Exactly one attempt — never silently falls back to another provider
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  });

  it('maps network errors to NETWORK_ERROR and client aborts to REQUEST_ABORTED', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }));
    await expect(
      solveQuestion(getDefaultPreferences(), { mode: 'code', question: 'x' })
    ).rejects.toMatchObject({ code: 'NETWORK_ERROR' });

    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal('fetch', vi.fn(async () => {
      const err = new Error('aborted');
      err.name = 'AbortError';
      throw err;
    }));
    try {
      await solveQuestion(getDefaultPreferences(), { mode: 'mcq', question: 'x' }, controller.signal);
      expect.fail('Should have rejected');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiClientError);
      expect((err as ApiClientError).code).toBe('REQUEST_ABORTED');
    }
  });
});

describe('OCRYX Extension Phase 3 — Account Isolation & Multipurpose Copy', () => {
  it('sanitizes savedAccounts by rejecting short tokens and capping at 5 accounts', () => {
    const accounts = Array.from({ length: 7 }, (_, i) => ({
      id: `user-${i}`,
      email: `user${i}@example.com`,
      name: `User ${i}`,
      sessionToken: i === 0 ? 'short' : `valid-session-token-00000${i}`,
      defaultProvider: 'gemini' as const,
    }));

    const clean = sanitizePreferencePatch({ savedAccounts: accounts });
    expect(clean.savedAccounts).toHaveLength(5);
    expect(clean.savedAccounts?.some((a) => a.id === 'user-0')).toBe(false);
  });

  it('removes outdated study-only slogans from manifest, Options, and Popup', () => {
    const manifest = readFileSync(resolve(__dirname, '../public/manifest.json'), 'utf8');
    const options = readFileSync(resolve(__dirname, '../src/options/Options.tsx'), 'utf8');
    const popup = readFileSync(resolve(__dirname, '../src/popup/Popup.tsx'), 'utf8');

    for (const content of [manifest, options, popup]) {
      expect(content).not.toMatch(/study companion/i);
      expect(content).not.toMatch(/study assistant/i);
    }
  });
});
