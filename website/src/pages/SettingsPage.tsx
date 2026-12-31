import { useCallback, useEffect, useState } from 'react';
import {
  ApiClientError,
  type ProviderSettingsItem,
  fetchUserSettings,
  removeUserApiKey,
  saveUserApiKey,
  testUserApiKey,
  updateUserPreferences,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { Link, usePageMeta } from '../lib/router';
import type { ProviderId } from '../lib/types';

export function SettingsPage() {
  usePageMeta(
    'API Settings — OCRYX',
    'Sign in with Google to securely encrypt and sync your Gemini, OpenAI, and Anthropic Claude API keys across devices.'
  );

  const {
    apiBaseUrl,
    user,
    savedAccounts,
    loading: authLoading,
    googleOAuthConfigured,
    refreshAuth,
    startGoogleSignIn,
    switchAccount,
    removeAccount,
    logout,
  } = useAuth();

  const [providers, setProviders] = useState<ProviderSettingsItem[]>([]);
  const [defaultProvider, setDefaultProvider] = useState<ProviderId>('gemini');
  const [settingsVersion, setSettingsVersion] = useState<number>(1);
  const [loadingSettings, setLoadingSettings] = useState(false);

  // Temporary in-memory key input buffers (cleared immediately after save — never persisted!)
  const [keyDrafts, setKeyDrafts] = useState<Record<ProviderId, string>>({
    gemini: '',
    openai: '',
    anthropic: '',
  });
  const [busyProvider, setBusyProvider] = useState<ProviderId | null>(null);
  const [busyPref, setBusyPref] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: 'ok' | 'warn' | 'error';
    message: string;
  } | null>(null);

  const loadSettings = useCallback(async () => {
    if (!user || !apiBaseUrl) return;
    setLoadingSettings(true);
    try {
      const data = await fetchUserSettings(apiBaseUrl);
      setProviders(data.providers);
      setDefaultProvider(data.defaultProvider);
      setSettingsVersion(data.settingsVersion);
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Could not load API settings.',
      });
    } finally {
      setLoadingSettings(false);
    }
  }, [apiBaseUrl, user]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSaveKey = async (provider: ProviderId) => {
    const raw = keyDrafts[provider].trim();
    if (raw.length < 12) {
      setFeedback({ kind: 'error', message: 'Please paste a valid API key before saving.' });
      return;
    }

    setBusyProvider(provider);
    setFeedback(null);
    try {
      await saveUserApiKey(apiBaseUrl, provider, raw);
      // Clear key from React memory immediately after encrypting on server
      setKeyDrafts((prev) => ({ ...prev, [provider]: '' }));
      setFeedback({
        kind: 'ok',
        message: `Encrypted and saved ${provider.toUpperCase()} API key. Raw key is never returned to the browser.`,
      });
      await loadSettings();
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to save API key.',
      });
    } finally {
      setBusyProvider(null);
    }
  };

  const handleTestKey = async (provider: ProviderId) => {
    setBusyProvider(provider);
    setFeedback(null);
    try {
      const res = await testUserApiKey(apiBaseUrl, provider);
      setFeedback({
        kind: res.ok ? 'ok' : 'warn',
        message: `${res.message} (${res.latencyMs} ms)`,
      });
      await loadSettings();
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Connection test failed.',
      });
      await loadSettings();
    } finally {
      setBusyProvider(null);
    }
  };

  const handleRemoveKey = async (provider: ProviderId) => {
    setBusyProvider(provider);
    setFeedback(null);
    try {
      await removeUserApiKey(apiBaseUrl, provider);
      setFeedback({
        kind: 'ok',
        message: `Removed ${provider.toUpperCase()} API key from your account.`,
      });
      await loadSettings();
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to remove API key.',
      });
    } finally {
      setBusyProvider(null);
    }
  };

  const handleSetDefault = async (provider: ProviderId) => {
    setBusyPref(true);
    setFeedback(null);
    try {
      const res = await updateUserPreferences(apiBaseUrl, provider, settingsVersion);
      setDefaultProvider(res.defaultProvider);
      setSettingsVersion(res.settingsVersion);
      setFeedback({
        kind: 'ok',
        message: `Default provider synced to ${provider.toUpperCase()} across all devices.`,
      });
      await refreshAuth();
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        setFeedback({
          kind: 'warn',
          message: 'Settings changed on another device. Reloaded latest synced state.',
        });
        await loadSettings();
      } else {
        setFeedback({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Could not update default provider.',
        });
      }
    } finally {
      setBusyPref(false);
    }
  };

  // Detect auth callback error/success query params
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const authError = params?.get('auth_error');

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="micro-label micro-label-red">Account · Encrypted Vault</span>
          <h1>API Key Settings &amp; Sync</h1>
          <p>
            Connect Google Gemini, OpenAI, and Anthropic Claude once. Keys are encrypted at rest
            with AES-256-GCM on the OCRYX backend, never exposed in browser responses, and synced
            across all your signed-in devices.
          </p>
        </div>
      </section>

      <section className="section band-charcoal">
        <div className="container">
          {authError && (
            <div className="callout callout-danger" role="alert" style={{ marginBottom: 24 }}>
              <strong>Sign-in error:</strong> Google authentication failed ({authError}). Please
              try again or verify server OAuth configuration.
            </div>
          )}

          {authLoading && (
            <div className="workspace-response-empty" role="status">
              <div className="spinner" aria-hidden="true" />
              <span>Checking account session…</span>
            </div>
          )}

          {!authLoading && !user && (
            <div className="workspace-panel" style={{ maxWidth: 640 }}>
              <span className="micro-label micro-label-red">Protected Route</span>
              <h2 className="section-title" style={{ fontSize: '2.4rem' }}>
                Sign in to manage API keys
              </h2>
              <p>
                API credentials and provider preferences are linked strictly to your individual
                OCRYX account. Never share your API keys with another user.
              </p>

              {googleOAuthConfigured ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, paddingTop: 8 }}>
                  <button type="button" className="btn btn-primary" onClick={startGoogleSignIn}>
                    Continue with Google
                  </button>
                </div>
              ) : (
                <div className="callout callout-warn">
                  <strong>Google OAuth not configured on backend yet:</strong> Set{' '}
                  <code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code>,{' '}
                  <code>GOOGLE_REDIRECT_URI</code>, and <code>ENCRYPTION_MASTER_KEY</code> in the
                  backend environment to enable live Google Sign-In. See <code>SETUP.md</code> for
                  step-by-step instructions.
                </div>
              )}

              <div style={{ paddingTop: 8 }}>
                <Link to="/app" className="btn btn-secondary btn-sm">
                  Back to Workspace
                </Link>
              </div>
            </div>
          )}

          {!authLoading && user && (
            <>
              <div
                className="workspace-panel"
                style={{
                  marginBottom: 28,
                  display: 'flex',
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <span className="micro-label micro-label-red">Signed In</span>
                  <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-primary)', marginTop: 4 }}>
                    {user.name}{' '}
                    <span style={{ color: 'var(--text-secondary)', fontSize: 14, fontWeight: 400 }}>
                      ({user.email})
                    </span>
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
                    Default provider: {defaultProvider.toUpperCase()} · Sync version v{settingsVersion}
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {googleOAuthConfigured && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={startGoogleSignIn}>
                      + Add Account
                    </button>
                  )}
                  <Link to="/app" className="btn btn-primary btn-sm">
                    Open /app Workspace
                  </Link>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => void logout()}>
                    Sign Out
                  </button>
                </div>
              </div>

              {savedAccounts.length > 0 && (
                <div className="workspace-panel" style={{ marginBottom: 28 }}>
                  <span className="micro-label micro-label-red">
                    Saved Google Accounts ({savedAccounts.length})
                  </span>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    Each account keeps its own encrypted API keys and default provider. Removing a
                    remembered account only signs it out of this device.
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {savedAccounts.map((acct) => (
                      <div
                        key={acct.id}
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          padding: '12px 14px',
                          border: `1px solid ${acct.active ? 'var(--red-crimson)' : 'var(--border-primary)'}`,
                          background: acct.active ? 'var(--wine-dark)' : 'var(--bg-obsidian)',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                            {acct.name}{' '}
                            {acct.active && <span className="tag-pill tag-pill-red">Active</span>}
                          </div>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                            {acct.email} · Default: {acct.defaultProvider.toUpperCase()}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          {!acct.active && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => void switchAccount(acct.id)}
                            >
                              Switch
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void removeAccount(acct.id)}
                          >
                            Remove from Device
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {feedback && (
                <div
                  role={feedback.kind === 'error' ? 'alert' : 'status'}
                  className={`callout ${
                    feedback.kind === 'error'
                      ? 'callout-danger'
                      : feedback.kind === 'warn'
                        ? 'callout-warn'
                        : 'callout-accent'
                  }`}
                  style={{ marginBottom: 24 }}
                >
                  {feedback.message}
                </div>
              )}

              {loadingSettings && providers.length === 0 ? (
                <div className="workspace-response-empty" role="status">
                  <div className="spinner" aria-hidden="true" />
                  <span>Loading encrypted provider settings…</span>
                </div>
              ) : (
                <div className="archive-list">
                  {providers.map((p, idx) => {
                    const isDefault = defaultProvider === p.id;
                    const isBusy = busyProvider === p.id;
                    return (
                      <div
                        key={p.id}
                        style={{
                          padding: '28px 0',
                          borderBottom: '1px solid var(--border-primary)',
                          display: 'grid',
                          gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.35fr)',
                          gap: 28,
                          alignItems: 'start',
                        }}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                            <span className="micro-index">0{idx + 1}</span>
                            <h2 className="section-title" style={{ fontSize: '2rem' }}>
                              {p.label}
                            </h2>
                            <span
                              className={`tag-pill ${
                                p.status === 'connected'
                                  ? 'tag-pill-ok'
                                  : p.status === 'invalid'
                                    ? 'tag-pill-danger'
                                    : ''
                              }`}
                            >
                              {p.status}
                            </span>
                            {isDefault && <span className="tag-pill tag-pill-red">Default</span>}
                          </div>

                          <p style={{ fontSize: 13.5 }}>{p.instructions}</p>

                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-muted)' }}>
                            Model: {p.defaultModel}
                            {p.keyHint ? ` · Saved key: ${p.keyHint}` : ''}
                            {p.lastTestedAt ? ` · Last tested: ${new Date(p.lastTestedAt).toLocaleString()}` : ''}
                          </div>

                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, paddingTop: 4 }}>
                            <a
                              href={p.docsUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-secondary btn-sm"
                            >
                              Get API Key ↗
                            </a>
                            <button
                              type="button"
                              className={`btn btn-sm ${isDefault ? 'btn-primary' : 'btn-secondary'}`}
                              disabled={isDefault || busyPref}
                              onClick={() => void handleSetDefault(p.id)}
                            >
                              {isDefault ? 'Default Provider' : 'Set as Default'}
                            </button>
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                          <label htmlFor={`key-${p.id}`} className="field-label">
                            {p.connected ? `Update ${p.label} API Key` : `Add ${p.label} API Key`}
                          </label>
                          <input
                            id={`key-${p.id}`}
                            type="password"
                            autoComplete="off"
                            className="text-input"
                            placeholder={`Paste your ${p.label} key (encrypted before storage)`}
                            value={keyDrafts[p.id]}
                            onChange={(e) =>
                              setKeyDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                          />
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={isBusy || keyDrafts[p.id].trim().length < 12}
                              onClick={() => void handleSaveKey(p.id)}
                            >
                              {isBusy ? 'Working…' : p.connected ? 'Update Key' : 'Save Key'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={isBusy || !p.connected}
                              onClick={() => void handleTestKey(p.id)}
                            >
                              Test Connection
                            </button>
                            {p.connected && (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                disabled={isBusy}
                                onClick={() => void handleRemoveKey(p.id)}
                              >
                                Remove Key
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="callout" style={{ marginTop: 28, fontSize: 13 }}>
                <strong>Security guarantee:</strong> Stored API keys are encrypted with AES-256-GCM
                on the backend, never written to <code>localStorage</code> or extension storage,
                never logged, and never sent back to the browser. Never share your API key with
                anyone.
              </div>
            </>
          )}
        </div>
      </section>
    </>
  );
}
