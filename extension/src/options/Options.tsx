import { useEffect, useState } from 'react';
import { checkBackendHealth } from '../shared/api';
import { MODES, PROVIDERS } from '../shared/constants';
import { clearStoredByokKey, loadPreferences, savePreferences } from '../shared/storage';
import type {
  HealthResponse,
  ProviderId,
  StudyGuidePreferences,
  StudyMode,
} from '../shared/types';

export function Options() {
  const [prefs, setPrefs] = useState<StudyGuidePreferences | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    loadPreferences().then((loaded) => {
      setPrefs(loaded);
      testConnection(loaded.backendUrl);
    });
  }, []);

  const testConnection = async (url: string) => {
    setChecking(true);
    setHealthError(null);
    try {
      const h = await checkBackendHealth(url);
      setHealth(h);
    } catch (err) {
      setHealth(null);
      setHealthError(err instanceof Error ? err.message : 'Backend unreachable.');
    } finally {
      setChecking(false);
    }
  };

  const handleSave = async () => {
    if (!prefs) return;
    const updated = await savePreferences(prefs);
    setPrefs(updated);
    setSavedMsg('Preferences saved (no question history is stored).');
    setTimeout(() => setSavedMsg(null), 2500);
    testConnection(updated.backendUrl);
  };

  const handleClearByok = async () => {
    await clearStoredByokKey();
    setPrefs((prev) => (prev ? { ...prev, byokKey: '' } : prev));
    setSavedMsg('Stored BYOK API key cleared.');
    setTimeout(() => setSavedMsg(null), 2500);
  };

  if (!prefs) {
    return <div className="sg-options">Loading settings…</div>;
  }

  return (
    <div className="sg-options">
      <header className="sg-opt-header">
        <div className="sg-opt-brand">
          <span className="sg-opt-dot" />
          <div>
            <h1>STUDY GUIDE — Settings</h1>
            <p className="sg-opt-sub">Your Intelligent AI Study Companion · Privacy-first configuration</p>
          </div>
        </div>
        <button type="button" className="sg-btn-primary" onClick={handleSave}>
          Save Settings
        </button>
      </header>

      {savedMsg && <div className="sg-saved-banner">{savedMsg}</div>}

      <section className="sg-card">
        <h2>Backend & Connectivity</h2>
        <div className="sg-field">
          <label htmlFor="backend-url">Study Guide API URL</label>
          <div className="sg-row">
            <input
              id="backend-url"
              type="url"
              className="sg-input"
              style={{ flex: 1, minWidth: 260 }}
              value={prefs.backendUrl}
              onChange={(e) => setPrefs({ ...prefs, backendUrl: e.target.value })}
              placeholder="http://localhost:8787"
            />
            <button
              type="button"
              className="sg-btn-secondary"
              disabled={checking}
              onClick={() => testConnection(prefs.backendUrl)}
            >
              {checking ? 'Checking…' : 'Test Connection'}
            </button>
          </div>
        </div>

        {health && (
          <>
            <div className="sg-status-ok">
              Connected to {health.service} v{health.version} · History stored on server:{' '}
              {health.historyStored ? 'Yes' : 'No'}
            </div>
            <div className="sg-provider-list">
              {health.providers.map((p) => (
                <div key={p.id} className="sg-provider-item">
                  <strong>{p.label}</strong>
                  <div className="sg-note">
                    {p.configured ? 'Server key configured' : 'No server key (BYOK available)'}
                  </div>
                  <div className="sg-note">Model: {p.defaultModel}</div>
                  <div className="sg-note">Images: {p.supportsImages ? 'Supported' : 'No'}</div>
                </div>
              ))}
            </div>
          </>
        )}
        {healthError && <div className="sg-status-err">{healthError}</div>}
      </section>

      <section className="sg-card">
        <h2>Defaults & AI Provider</h2>
        <div className="sg-field">
          <label htmlFor="default-mode">Default Response Mode</label>
          <select
            id="default-mode"
            className="sg-select"
            value={prefs.mode}
            onChange={(e) => setPrefs({ ...prefs, mode: e.target.value as StudyMode })}
          >
            {MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} — {m.description}
              </option>
            ))}
          </select>
        </div>

        <div className="sg-field">
          <label htmlFor="default-provider">Preferred AI Provider</label>
          <select
            id="default-provider"
            className="sg-select"
            value={prefs.provider}
            onChange={(e) => setPrefs({ ...prefs, provider: e.target.value as ProviderId })}
          >
            {PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="sg-card">
        <h2>Optional Bring Your Own Key (BYOK)</h2>
        <div className="sg-warn-box">
          By default, Study Guide uses your backend server&apos;s API keys (owner-funded mode). Only
          enter a personal key if your backend has <code>ALLOW_BYOK=true</code> and you trust the
          backend URL above. Your key is stored locally in <code>chrome.storage.local</code> and
          forwarded only via the <code>X-Provider-Api-Key</code> request header. It is never logged
          or stored by the Study Guide backend.
        </div>
        <div className="sg-field">
          <label htmlFor="byok-key">Personal Provider API Key (Optional)</label>
          <div className="sg-row">
            <input
              id="byok-key"
              type="password"
              className="sg-input"
              style={{ flex: 1, minWidth: 260 }}
              value={prefs.byokKey}
              onChange={(e) => setPrefs({ ...prefs, byokKey: e.target.value })}
              placeholder="Leave blank to use server-configured keys"
              autoComplete="off"
            />
            <button type="button" className="sg-btn-secondary" onClick={handleClearByok}>
              Clear Key
            </button>
          </div>
        </div>
      </section>

      <section className="sg-card">
        <h2>Keyboard Toggle & Shortcuts</h2>
        <p className="sg-note">
          STUDY GUIDE uses one primary global Chrome shortcut to toggle the extension ON and OFF
          (customizable at <code>chrome://extensions/shortcuts</code>):
        </p>
        <ul className="sg-privacy-list">
          <li>
            <strong>Primary ON/OFF toggle:</strong> <span className="sg-kbd">Ctrl+Shift+A</span>{' '}
            (<span className="sg-kbd">Command+Shift+A</span> on macOS). Turning OFF closes the
            floating assistant, aborts pending requests, clears temporary questions/answers/images,
            and updates the popup to OFF. Turning ON starts a fresh empty session.
          </li>
          <li>
            <strong>Chrome conflict note:</strong> Some Chrome builds assign{' '}
            <span className="sg-kbd">Ctrl+Shift+A</span> to <em>Tab Search</em>. If Chrome does not
            deliver it to Study Guide, reassign it at <code>chrome://extensions/shortcuts</code>.
          </li>
          <li>
            <strong>Floating assistant shortcut:</strong>{' '}
            <span className="sg-kbd">Alt+Shift+S</span> (when Study Guide is ON).
          </li>
          <li>
            <strong>Optional in-page backtick deactivation:</strong> Pressing{' '}
            <span className="sg-kbd">`</span> when focus is <em>outside</em> any text input turns
            Study Guide OFF immediately.
          </li>
        </ul>

        <label className="sg-toggle">
          <input
            type="checkbox"
            checked={prefs.emergencyBacktickEnabled}
            onChange={(e) =>
              setPrefs({ ...prefs, emergencyBacktickEnabled: e.target.checked })
            }
          />
          <span>Enable bare backtick (`) deactivation outside text inputs</span>
        </label>

        {!prefs.enabled && (
          <div className="sg-row">
            <span className="sg-note">Study Guide is currently OFF.</span>
            <button
              type="button"
              className="sg-btn-primary"
              onClick={async () => {
                const updated = await savePreferences({ enabled: true });
                setPrefs(updated);
              }}
            >
              Turn ON (Fresh Session)
            </button>
          </div>
        )}
      </section>

      <section className="sg-card">
        <h2>Privacy & No-History Guarantee</h2>
        <ul className="sg-privacy-list">
          <li>
            <strong>Stored locally:</strong> Only your preferences (mode, backend URL, provider,
            shortcut toggle, anonymous client ID, and optional BYOK key).
          </li>
          <li>
            <strong>Never stored:</strong> Submitted questions, AI responses, uploaded images, chat
            history, or search history.
          </li>
          <li>
            <strong>Backend logging:</strong> Only anonymous metadata (mode, provider, model, token
            counts, latency, hashed client ID). Question content and keys are redacted.
          </li>
          <li>
            <strong>AI provider retention:</strong> Submitted content is transmitted to your
            configured AI provider (Google Gemini, Anthropic, or OpenAI) and is subject to that
            provider&apos;s own data retention policies.
          </li>
        </ul>
      </section>
    </div>
  );
}
