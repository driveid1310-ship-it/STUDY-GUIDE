import { useEffect, useState } from 'react';
import { BrandMark } from '../components/BrandMark';
import {
  type ExtensionAuthUser,
  type ExtensionSettingsResponse,
  checkBackendHealth,
  fetchExtensionAuthMe,
  fetchExtensionSyncedSettings,
  logoutExtensionSession,
} from '../shared/api';
import { signInWithGoogleNative } from '../shared/auth';
import { DEFAULT_WEB_APP_URL, MODES, PROVIDERS } from '../shared/constants';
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
  const [authUser, setAuthUser] = useState<ExtensionAuthUser | null>(null);
  const [syncedSettings, setSyncedSettings] = useState<ExtensionSettingsResponse | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleNativeGoogleSignIn = async () => {
    if (!prefs) return;
    setSigningIn(true);
    setAuthError(null);
    try {
      const result = await signInWithGoogleNative(prefs.backendUrl);
      const existing = (prefs.savedAccounts ?? []).filter((a) => a.id !== result.user.id);
      const nextSaved = [
        {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
          defaultProvider: result.user.defaultProvider,
          sessionToken: result.sessionToken,
        },
        ...existing,
      ].slice(0, 5);
      const updated = await savePreferences({
        authToken: result.sessionToken,
        savedAccounts: nextSaved,
        provider: result.user.defaultProvider,
        byokKey: '',
      });
      setPrefs(updated);
      setAuthUser(result.user);
      await syncAccount(updated.backendUrl, updated.authToken);
      setSavedMsg(`Signed in as ${result.user.email}. Synced provider settings.`);
      setTimeout(() => setSavedMsg(null), 3000);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const syncAccount = async (backendUrl: string, authToken?: string) => {
    try {
      const me = await fetchExtensionAuthMe(backendUrl, authToken);
      if (me.authenticated && me.user) {
        setAuthUser(me.user);
        const s = await fetchExtensionSyncedSettings(backendUrl, authToken);
        setSyncedSettings(s);
        if (s) {
          setPrefs((prev) => (prev ? { ...prev, provider: s.defaultProvider } : prev));
        }
      } else {
        setAuthUser(null);
        setSyncedSettings(null);
      }
    } catch {
      setAuthUser(null);
      setSyncedSettings(null);
    }
  };

  useEffect(() => {
    loadPreferences().then((loaded) => {
      setPrefs(loaded);
      testConnection(loaded.backendUrl);
      void syncAccount(loaded.backendUrl, loaded.authToken);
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
          <BrandMark size={32} />
          <div>
            <h1>OCRYX — Settings</h1>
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
          <label htmlFor="backend-url">OCRYX API URL</label>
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
        <h2>OCRYX Account &amp; Encrypted API Keys</h2>
        <div className="sg-warn-box">
          For security, OCRYX stores AI provider API keys encrypted with{' '}
          <strong>AES-256-GCM on the backend</strong> — never inside Chrome extension storage.
          Sign in with Google on the OCRYX web app to manage Gemini, OpenAI, and Claude keys and
          sync your default provider across devices.
        </div>

        <div className="sg-field">
          <label htmlFor="web-app-url">OCRYX Web App URL</label>
          <input
            id="web-app-url"
            type="url"
            className="sg-input"
            value={prefs.webAppUrl ?? DEFAULT_WEB_APP_URL}
            onChange={(e) => setPrefs({ ...prefs, webAppUrl: e.target.value })}
            placeholder="http://localhost:5173"
          />
        </div>

        {authUser ? (
          <div className="sg-status-ok">
            Signed in as <strong>{authUser.name}</strong> ({authUser.email}) · Synced default:{' '}
            <strong>{syncedSettings?.defaultProvider ?? authUser.defaultProvider}</strong>
            {syncedSettings && (
              <div className="sg-note" style={{ marginTop: 6 }}>
                Connected providers:{' '}
                {syncedSettings.providers
                  .filter((p) => p.connected)
                  .map((p) => `${p.label} (${p.keyHint ?? 'saved'})`)
                  .join(', ') || 'None yet — add keys in API Settings'}
              </div>
            )}
          </div>
        ) : (
          <div className="sg-note">Not signed in to an OCRYX account yet.</div>
        )}

        {(prefs.savedAccounts?.length ?? 0) > 0 && (
          <div className="sg-field">
            <label>Saved Accounts on This Device</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {(prefs.savedAccounts ?? []).map((acct) => {
                const isActive = acct.sessionToken === prefs.authToken;
                return (
                  <div
                    key={acct.id}
                    className="sg-row"
                    style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
                  >
                    <span className="sg-note">
                      <strong>{acct.name}</strong> ({acct.email}) · Default: {acct.defaultProvider}
                      {isActive ? ' · Active' : ''}
                    </span>
                    <div className="sg-row" style={{ gap: 6 }}>
                      {!isActive && (
                        <button
                          type="button"
                          className="sg-btn-secondary"
                          onClick={async () => {
                            const updated = await savePreferences({
                              authToken: acct.sessionToken,
                              provider: acct.defaultProvider,
                            });
                            setPrefs(updated);
                            await syncAccount(updated.backendUrl, updated.authToken);
                            setSavedMsg(`Switched to ${acct.email}.`);
                            setTimeout(() => setSavedMsg(null), 2500);
                          }}
                        >
                          Switch
                        </button>
                      )}
                      <button
                        type="button"
                        className="sg-btn-secondary"
                        onClick={async () => {
                          await logoutExtensionSession(prefs.backendUrl, acct.sessionToken);
                          const remaining = (prefs.savedAccounts ?? []).filter((a) => a.id !== acct.id);
                          const nextActive = isActive ? remaining[0] : undefined;
                          const updated = await savePreferences({
                            savedAccounts: remaining,
                            authToken: isActive ? (nextActive?.sessionToken ?? '') : prefs.authToken,
                            provider: isActive && nextActive ? nextActive.defaultProvider : prefs.provider,
                          });
                          setPrefs(updated);
                          await syncAccount(updated.backendUrl, updated.authToken);
                          setSavedMsg(`Removed ${acct.email} from this device.`);
                          setTimeout(() => setSavedMsg(null), 2500);
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {authError && <div className="sg-status-err">{authError}</div>}

        <div className="sg-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="sg-btn-primary"
            disabled={signingIn}
            onClick={() => void handleNativeGoogleSignIn()}
          >
            {signingIn ? 'Signing in…' : authUser ? '+ Add Google Account' : 'Continue with Google'}
          </button>
          <button
            type="button"
            className={authUser ? 'sg-btn-primary' : 'sg-btn-secondary'}
            onClick={() => {
              const target = `${(prefs.webAppUrl ?? DEFAULT_WEB_APP_URL).replace(/\/+$/, '')}/settings`;
              window.open(target, '_blank', 'noopener,noreferrer');
            }}
          >
            {authUser ? 'Manage Encrypted API Keys ↗' : 'Open Web API Settings ↗'}
          </button>
          <button
            type="button"
            className="sg-btn-secondary"
            onClick={() => void syncAccount(prefs.backendUrl, prefs.authToken)}
          >
            Refresh Sync
          </button>
          {(authUser || prefs.authToken) && (
            <button
              type="button"
              className="sg-btn-secondary"
              onClick={async () => {
                await logoutExtensionSession(prefs.backendUrl, prefs.authToken);
                const updated = await savePreferences({ authToken: '' });
                setPrefs(updated);
                setAuthUser(null);
                setSyncedSettings(null);
                setSavedMsg('Signed out from OCRYX.');
                setTimeout(() => setSavedMsg(null), 2500);
              }}
            >
              Sign Out
            </button>
          )}
          {prefs.byokKey && (
            <button type="button" className="sg-btn-secondary" onClick={handleClearByok}>
              Clear Legacy Local Key
            </button>
          )}
        </div>
      </section>

      <section className="sg-card">
        <h2>Keyboard Toggle</h2>
        <p className="sg-note">
          OCRYX registers <strong>one</strong> global Chrome shortcut to toggle the entire
          extension ON and OFF (customizable at <code>chrome://extensions/shortcuts</code>):
        </p>
        <ul className="sg-privacy-list">
          <li>
            <strong>Primary ON/OFF toggle:</strong> <span className="sg-kbd">Ctrl+Shift+A</span>{' '}
            (<span className="sg-kbd">Command+Shift+A</span> on macOS). Turning OFF removes the
            floating assistant UI, stops accepting requests, aborts pending requests, clears
            temporary questions/answers/images, and updates the popup to OFF. Turning ON starts a
            completely fresh empty session.
          </li>
          <li>
            <strong>Chrome conflict note:</strong> Some Chrome builds assign{' '}
            <span className="sg-kbd">Ctrl+Shift+A</span> to <em>Tab Search</em>. If Chrome does not
            deliver it to OCRYX, reassign it at <code>chrome://extensions/shortcuts</code>.
          </li>
        </ul>

        {!prefs.enabled && (
          <div className="sg-row">
            <span className="sg-note">OCRYX is currently OFF.</span>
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
