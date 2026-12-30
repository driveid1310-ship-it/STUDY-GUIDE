import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { solveQuestion } from '../src/shared/api';
import { parseResponseSegments, tokenizeCode } from '../src/shared/markdown';
import { SessionStateManager } from '../src/shared/session';
import { getDefaultPreferences, sanitizePreferencePatch } from '../src/shared/storage';
import { isGoogleDocsDocument } from '../src/content/selection';
import type { SessionState } from '../src/shared/types';

const manifestPath = resolve(__dirname, '../public/manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('STUDY GUIDE Extension — Manifest V3 & Permissions', () => {
  it('uses Manifest V3 with required entrypoints and CSP', () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.name).toBe('STUDY GUIDE');
    expect(manifest.background.service_worker).toBe('service-worker.js');
    expect(manifest.action.default_popup).toBe('popup.html');
    expect(manifest.options_page).toBe('options.html');
    expect(manifest.content_security_policy.extension_pages).toContain("script-src 'self'");
    expect(manifest.content_security_policy.extension_pages).not.toContain('unsafe-eval');
  });

  it('requests only minimal necessary permissions', () => {
    expect(manifest.permissions).toEqual(['storage', 'activeTab', 'contextMenus']);
    expect(manifest.permissions).not.toContain('history');
    expect(manifest.permissions).not.toContain('cookies');
    expect(manifest.permissions).not.toContain('tabs');
    expect(manifest.permissions).not.toContain('webRequest');
  });

  it('registers Ctrl+Shift+A as the single primary ON/OFF toggle shortcut', () => {
    expect(manifest.commands['toggle-study-guide'].suggested_key.default).toBe('Ctrl+Shift+A');
    expect(manifest.commands['toggle-study-guide'].suggested_key.mac).toBe('Command+Shift+A');
    expect(manifest.commands['toggle-assistant'].suggested_key.default).toBe('Alt+Shift+S');
  });
});

describe('STUDY GUIDE Extension — SessionStateManager (Ctrl+Shift+A Toggle)', () => {
  function createHarness(initialEnabled = true, debounceMs = 180) {
    let persisted = initialEnabled;
    const onDeactivate = vi.fn();
    const events: SessionState[] = [];

    const manager = new SessionStateManager(
      {
        loadEnabled: async () => persisted,
        persistEnabled: async (val) => {
          persisted = val;
        },
        onDeactivate,
        onStateChange: (state) => events.push(state),
      },
      debounceMs
    );

    return {
      manager,
      getPersisted: () => persisted,
      onDeactivate,
      events,
    };
  }

  it('toggles ON -> OFF -> ON, clearing on OFF and creating a fresh sessionVersion on ON', async () => {
    const h = createHarness(true);
    const initial = await h.manager.hydrate();
    expect(initial).toEqual({ enabled: true, sessionVersion: 1 });

    // ON -> OFF
    const off = await h.manager.toggle(1000);
    expect(off.changed).toBe(true);
    expect(off.state.enabled).toBe(false);
    expect(off.state.sessionVersion).toBe(2);
    expect(h.getPersisted()).toBe(false);
    expect(h.onDeactivate).toHaveBeenCalledTimes(1);

    // OFF -> ON (after debounce window)
    const on = await h.manager.toggle(1250);
    expect(on.changed).toBe(true);
    expect(on.state.enabled).toBe(true);
    expect(on.state.sessionVersion).toBe(3);
    expect(h.getPersisted()).toBe(true);
    expect(h.events).toEqual([
      { enabled: false, sessionVersion: 2 },
      { enabled: true, sessionVersion: 3 },
    ]);
  });

  it('debounces rapid duplicate shortcut presses', async () => {
    const h = createHarness(true, 200);
    await h.manager.hydrate();

    const first = await h.manager.toggle(1000);
    const duplicate = await h.manager.toggle(1050);

    expect(first.changed).toBe(true);
    expect(first.state.enabled).toBe(false);
    expect(duplicate.changed).toBe(false);
    expect(duplicate.state.enabled).toBe(false);
    expect(h.onDeactivate).toHaveBeenCalledTimes(1);
  });

  it('rejects requests when disabled and discards late responses after OFF -> ON', async () => {
    const h = createHarness(true);
    const v1 = (await h.manager.hydrate()).sessionVersion;
    expect(h.manager.isRequestCurrent(v1)).toBe(true);

    // Turn OFF while request v1 is in flight
    await h.manager.setEnabled(false);
    expect(h.manager.isRequestCurrent(v1)).toBe(false);

    // Turn ON to start fresh session
    await h.manager.setEnabled(true);
    const vFresh = h.manager.getState().sessionVersion;
    expect(vFresh).toBeGreaterThan(v1);
    // Late response from v1 must NOT be accepted into fresh session
    expect(h.manager.isRequestCurrent(v1)).toBe(false);
    expect(h.manager.isRequestCurrent(vFresh)).toBe(true);
  });

  it('survives service worker restart by hydrating persisted enabled state', async () => {
    const h = createHarness(false);
    const state = await h.manager.hydrate();
    expect(state.enabled).toBe(false);
    expect(h.manager.isRequestCurrent(state.sessionVersion)).toBe(false);
  });
});

describe('STUDY GUIDE Extension — No-History Storage Sanitization', () => {
  it('strips question, answer, and image fields from preference patches', () => {
    const clean = sanitizePreferencePatch({
      mode: 'code',
      provider: 'anthropic',
      enabled: false,
      question: 'Should NEVER be persisted',
      answer: 'Should NEVER be persisted',
      image: 'base64-secret-image',
      history: ['item1'],
      emergencyBacktickEnabled: false,
    });

    expect(clean).toEqual({
      mode: 'code',
      provider: 'anthropic',
      enabled: false,
      emergencyBacktickEnabled: false,
    });
    expect('question' in clean).toBe(false);
    expect('answer' in clean).toBe(false);
    expect('image' in clean).toBe(false);
    expect('history' in clean).toBe(false);
  });

  it('rejects invalid modes or providers', () => {
    const clean = sanitizePreferencePatch({
      mode: 'answer-key',
      provider: 'unknown-provider',
    });
    expect(clean).toEqual({});
  });

  it('defaults to MCQ mode and enabled state', () => {
    const defs = getDefaultPreferences();
    expect(defs.mode).toBe('mcq');
    expect(defs.enabled).toBe(true);
    expect(defs.emergencyBacktickEnabled).toBe(true);
    expect(defs.clientId).toMatch(/^sg_[a-f0-9]{24}$/);
  });
});

describe('STUDY GUIDE Extension — Safe Markdown & Code Tokenization', () => {
  it('splits prose and fenced code blocks cleanly without HTML injection', () => {
    const raw =
      'Here is the fix:\n```python\ndef add(a, b):\n    # sum\n    return a + b\n```\nTime complexity: O(1)';
    const segments = parseResponseSegments(raw);

    expect(segments).toHaveLength(3);
    expect(segments[0]).toEqual({ type: 'text', content: 'Here is the fix:' });
    expect(segments[1]).toEqual({
      type: 'code',
      language: 'python',
      content: 'def add(a, b):\n    # sum\n    return a + b',
    });
    expect(segments[2]).toEqual({ type: 'text', content: 'Time complexity: O(1)' });

    const tokens = tokenizeCode(segments[1]!.content);
    expect(tokens.some((t) => t.kind === 'keyword' && t.value === 'def')).toBe(true);
    expect(tokens.some((t) => t.kind === 'comment' && t.value === '# sum')).toBe(true);
    expect(tokens.some((t) => t.kind === 'keyword' && t.value === 'return')).toBe(true);
  });
});

describe('STUDY GUIDE Extension — Google Docs Detection', () => {
  it('accurately detects Google Docs document URLs', () => {
    expect(isGoogleDocsDocument('https://docs.google.com/document/d/1abc123/edit')).toBe(true);
    expect(isGoogleDocsDocument('https://docs.google.com/spreadsheets/d/1abc123/edit')).toBe(false);
    expect(isGoogleDocsDocument('https://example.com/quiz')).toBe(false);
  });
});

describe('STUDY GUIDE Extension — API Client', () => {
  it('sends BYOK header when configured and uses no-store cache policy', async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      expect(headers['X-Provider-Api-Key']).toBe('my-byok-key');
      expect(init.cache).toBe('no-store');
      return new Response(
        JSON.stringify({
          answer: 'B. Mitochondria',
          mode: 'mcq',
          provider: 'gemini',
          model: 'gemini-2.5-flash',
          accessMode: 'byok',
          quota: { dailyUsed: 1, dailyLimit: 200, remaining: 199 },
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const prefs = { ...getDefaultPreferences(), byokKey: 'my-byok-key' };
    const result = await solveQuestion(prefs, { mode: 'mcq', question: 'Powerhouse of cell?' });
    expect(result.answer).toBe('B. Mitochondria');
    expect(result.accessMode).toBe('byok');
  });
});
