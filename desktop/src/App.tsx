import { useCallback, useEffect, useRef, useState } from 'react';
import { BrandMark } from './components/BrandMark';
import { fetchAuthMe, fetchSettings, logoutSession, solveQuestion } from './lib/api';
import type {
  AuthUser,
  ChatMessage,
  GhostSettings,
  ProviderId,
  SettingsResponse,
  StudyMode,
} from './lib/types';

const MODES: Array<{ id: StudyMode; label: string }> = [
  { id: 'smart', label: 'Smart' },
  { id: 'explanation', label: 'Explain' },
  { id: 'mcq', label: 'MCQ' },
  { id: 'code', label: 'Code' },
];

const PROVIDERS: Array<{ id: ProviderId; label: string }> = [
  { id: 'gemini', label: 'Google Gemini' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'anthropic', label: 'Anthropic Claude' },
];

const FALLBACK_SETTINGS: GhostSettings = {
  width: 320,
  height: 420,
  alwaysOnTop: true,
  opacity: 0.96,
  launchOnStartup: false,
  backendUrl: 'http://localhost:8787',
  webAppUrl: 'http://localhost:5173',
  mode: 'smart',
  provider: 'gemini',
  toggleShortcut: 'CommandOrControl+Shift+G',
  focusShortcut: 'CommandOrControl+Shift+F',
};

export function App() {
  const [settings, setSettings] = useState<GhostSettings>(FALLBACK_SETTINGS);
  const [view, setView] = useState<'chat' | 'settings'>('chat');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accountSettings, setAccountSettings] = useState<SettingsResponse | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [tokenInput, setTokenInput] = useState('');
  const [encryptionOk, setEncryptionOk] = useState(true);
  const [shortcutWarnings, setShortcutWarnings] = useState<string[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Active-session-only messages (never persisted to disk)
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const syncAccount = useCallback(async (backendUrl: string, sessionToken: string | null) => {
    try {
      const me = await fetchAuthMe(backendUrl, sessionToken);
      if (me.authenticated && me.user) {
        setUser(me.user);
        const remote = await fetchSettings(backendUrl, sessionToken);
        setAccountSettings(remote);
        if (remote?.defaultProvider) {
          setSettings((prev) => ({ ...prev, provider: remote.defaultProvider }));
        }
      } else {
        setUser(null);
        setAccountSettings(null);
      }
    } catch {
      setUser(null);
      setAccountSettings(null);
    }
  }, []);

  useEffect(() => {
    const bridge = window.ocryxGhost;
    if (!bridge) return;

    void bridge.getState().then(async (state) => {
      setSettings(state.settings);
      setShortcutWarnings(state.shortcutWarnings);
      setEncryptionOk(state.encryptionAvailable);
      const savedToken = await bridge.getToken();
      setToken(savedToken);
      void syncAccount(state.settings.backendUrl, savedToken);
    });

    const offFocus = bridge.onFocusInput(() => {
      setView('chat');
      setTimeout(() => inputRef.current?.focus(), 40);
    });
    return offFocus;
  }, [syncAccount]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const patchSettings = async (partial: Partial<GhostSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
    if (!window.ocryxGhost) return;
    const res = await window.ocryxGhost.updateSettings(partial);
    setSettings(res.settings);
    setShortcutWarnings(res.shortcutWarnings);
  };

  const handleSend = async () => {
    const question = input.trim();
    if (!question || loading) return;

    setInput('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question,
      mode: settings.mode,
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await solveQuestion(
        settings.backendUrl,
        token,
        { question, mode: settings.mode, provider: settings.provider },
        controller.signal
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: result.answer,
          mode: result.mode,
          provider: result.provider,
          detectedType: result.detectedType,
        },
      ]);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'error',
          text: err instanceof Error ? err.message : 'Unable to reach OCRYX backend.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToken = async () => {
    const cleaned = tokenInput.trim();
    if (!cleaned) return;
    setStatusMsg(null);
    if (window.ocryxGhost) {
      const ok = await window.ocryxGhost.setToken(cleaned);
      if (!ok) {
        setStatusMsg('OS encryption unavailable; cannot store session token.');
        return;
      }
    }
    setToken(cleaned);
    setTokenInput('');
    await syncAccount(settings.backendUrl, cleaned);
    setStatusMsg('Session connected.');
  };

  const handleLogout = async () => {
    await logoutSession(settings.backendUrl, token);
    if (window.ocryxGhost) await window.ocryxGhost.setToken(null);
    setToken(null);
    setUser(null);
    setAccountSettings(null);
    setStatusMsg('Signed out.');
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
  };

  const activeProviderLabel =
    PROVIDERS.find((p) => p.id === settings.provider)?.label ?? settings.provider;

  return (
    <div className="ghost-shell">
      <header className="ghost-header">
        <div className="ghost-brand">
          <BrandMark size={19} />
          <span className="ghost-wordmark">OCRYX</span>
          <span className="ghost-badge">Ghost</span>
        </div>

        <div className="ghost-controls">
          <button
            type="button"
            className={`ghost-icon-btn${settings.alwaysOnTop ? ' active' : ''}`}
            title={settings.alwaysOnTop ? 'Always on top: ON' : 'Always on top: OFF'}
            aria-label="Toggle always on top"
            onClick={() => void patchSettings({ alwaysOnTop: !settings.alwaysOnTop })}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
            </svg>
          </button>
          <button
            type="button"
            className={`ghost-icon-btn${view === 'settings' ? ' active' : ''}`}
            title="Ghost Mode Settings"
            aria-label="Toggle settings"
            onClick={() => setView((v) => (v === 'settings' ? 'chat' : 'settings'))}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.4 1.09H21a2 2 0 1 1 0 4h-.09c-.63.07-1.14.49-1.51 1z" />
            </svg>
          </button>
          <button
            type="button"
            className="ghost-icon-btn"
            title="Minimize"
            aria-label="Minimize window"
            onClick={() => void window.ocryxGhost?.minimize()}
          >
            —
          </button>
          <button
            type="button"
            className="ghost-icon-btn danger"
            title="Hide to tray"
            aria-label="Hide window to system tray"
            onClick={() => void window.ocryxGhost?.hide()}
          >
            ×
          </button>
        </div>
      </header>

      {view === 'chat' ? (
        <>
          <div className="ghost-modes" role="tablist" aria-label="AI Mode">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={settings.mode === m.id}
                className={`ghost-mode-btn${settings.mode === m.id ? ' active' : ''}`}
                onClick={() => void patchSettings({ mode: m.id })}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="ghost-meta-bar">
            <span>
              <span className={`ghost-dot${user ? ' ok' : ''}`} />
              {user ? user.email.split('@')[0] : 'Not signed in'} · {activeProviderLabel}
            </span>
            {messages.length > 0 && (
              <button
                type="button"
                className="ghost-clear-link"
                onClick={() => {
                  abortRef.current?.abort();
                  setMessages([]);
                }}
              >
                Clear
              </button>
            )}
          </div>

          <main className="ghost-messages">
            {messages.length === 0 && (
              <div className="ghost-empty">
                <BrandMark size={34} />
                <p>
                  Compact floating assistant ready. Press <strong>Enter</strong> to send or{' '}
                  <strong>Shift+Enter</strong> for a new line.
                </p>
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={`ghost-msg ${m.role}`}>
                <div>{m.text}</div>
                {m.role === 'assistant' && (
                  <div className="ghost-msg-foot">
                    <span>
                      {m.provider ?? settings.provider}
                      {m.detectedType ? ` · ${m.detectedType}` : ''}
                    </span>
                    <button
                      type="button"
                      className="ghost-copy-btn"
                      onClick={() => void handleCopy(m.id, m.text)}
                    >
                      {copiedId === m.id ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                )}
              </div>
            ))}

            {loading && <div className="ghost-msg assistant">Thinking…</div>}
            <div ref={bottomRef} />
          </main>

          <form
            className="ghost-composer"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
          >
            <textarea
              ref={inputRef}
              className="ghost-input"
              placeholder="Ask anything…"
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
            />
            <button
              type="submit"
              className="ghost-send-btn"
              disabled={loading || !input.trim()}
            >
              Send
            </button>
          </form>
        </>
      ) : (
        <div className="ghost-settings">
          <section className="ghost-section">
            <h2 className="ghost-section-title">OCRYX Account</h2>
            {user ? (
              <>
                <div className="ghost-row">
                  <span>Signed in: <strong>{user.email}</strong></span>
                </div>
                <div className="ghost-row">
                  <button
                    type="button"
                    className="ghost-btn-sm"
                    onClick={() => void syncAccount(settings.backendUrl, token)}
                  >
                    Refresh
                  </button>
                  <button type="button" className="ghost-btn-sm" onClick={() => void handleLogout()}>
                    Sign out
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="ghost-note">
                  Sign in via OCRYX web settings to manage encrypted API keys. No raw provider keys
                  are stored on the desktop app.
                </p>
                <button
                  type="button"
                  className="ghost-btn-primary"
                  onClick={() => void window.ocryxGhost?.openExternal(`${settings.webAppUrl}/settings`)}
                >
                  Open OCRYX Web Settings
                </button>
                <div className="ghost-field">
                  <label htmlFor="session-token">Session token (DPAPI encrypted)</label>
                  <input
                    id="session-token"
                    type="password"
                    className="ghost-text-input"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste opaque session token"
                  />
                </div>
                <button
                  type="button"
                  className="ghost-btn-sm"
                  disabled={!tokenInput.trim() || !encryptionOk}
                  onClick={() => void handleSaveToken()}
                >
                  Connect Session
                </button>
              </>
            )}
            {statusMsg && <p className="ghost-note" style={{ color: '#f2eeee' }}>{statusMsg}</p>}
          </section>

          <section className="ghost-section">
            <h2 className="ghost-section-title">AI Provider & Backend</h2>
            <div className="ghost-field">
              <label htmlFor="provider-select">Active Provider</label>
              <select
                id="provider-select"
                className="ghost-select"
                value={settings.provider}
                onChange={(e) => void patchSettings({ provider: e.target.value as ProviderId })}
              >
                {PROVIDERS.map((p) => {
                  const status = accountSettings?.providers.find((s) => s.id === p.id);
                  return (
                    <option key={p.id} value={p.id}>
                      {p.label}
                      {status?.connected ? ` (connected ${status.keyHint ?? ''})` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="ghost-field">
              <label htmlFor="backend-url">Backend URL</label>
              <input
                id="backend-url"
                type="url"
                className="ghost-text-input"
                value={settings.backendUrl}
                onChange={(e) => void patchSettings({ backendUrl: e.target.value })}
              />
            </div>
          </section>

          <section className="ghost-section">
            <h2 className="ghost-section-title">Window & Shortcuts</h2>
            <div className="ghost-row">
              <span>Always on top</span>
              <input
                type="checkbox"
                checked={settings.alwaysOnTop}
                onChange={(e) => void patchSettings({ alwaysOnTop: e.target.checked })}
              />
            </div>
            <div className="ghost-field">
              <label htmlFor="opacity-range">Opacity ({Math.round(settings.opacity * 100)}%)</label>
              <input
                id="opacity-range"
                type="range"
                min={0.55}
                max={1}
                step={0.05}
                value={settings.opacity}
                onChange={(e) => void patchSettings({ opacity: Number(e.target.value) })}
              />
            </div>
            <div className="ghost-field">
              <label htmlFor="toggle-shortcut">Toggle Shortcut</label>
              <input
                id="toggle-shortcut"
                type="text"
                className="ghost-text-input"
                value={settings.toggleShortcut}
                onChange={(e) => void patchSettings({ toggleShortcut: e.target.value })}
              />
            </div>
            <div className="ghost-field">
              <label htmlFor="focus-shortcut">Focus Input Shortcut</label>
              <input
                id="focus-shortcut"
                type="text"
                className="ghost-text-input"
                value={settings.focusShortcut}
                onChange={(e) => void patchSettings({ focusShortcut: e.target.value })}
              />
            </div>
            <div className="ghost-row">
              <span>Launch on Windows startup</span>
              <input
                type="checkbox"
                checked={settings.launchOnStartup}
                onChange={(e) => void patchSettings({ launchOnStartup: e.target.checked })}
              />
            </div>
            {shortcutWarnings.map((w) => (
              <p key={w} className="ghost-note" style={{ color: '#f6c4cc' }}>{w}</p>
            ))}
          </section>

          <section className="ghost-section">
            <h2 className="ghost-section-title">Screen Sharing</h2>
            <p className="ghost-note">
              Ghost Mode runs as a standard separate native window. When sharing a single app
              window, OCRYX is excluded automatically by the OS. When sharing your entire display,
              Ghost Mode may appear. It does not alter or bypass capture software.
            </p>
            <button
              type="button"
              className="ghost-btn-sm"
              onClick={() => void window.ocryxGhost?.quit()}
            >
              Quit Ghost Mode
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
