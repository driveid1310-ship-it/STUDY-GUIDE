import { useEffect, useRef, useState } from 'react';
import { ImagePicker } from '../components/ImagePicker';
import { ModeSelector } from '../components/ModeSelector';
import { ResponseView } from '../components/ResponseView';
import { MODES } from '../shared/constants';
import { STORAGE_KEY } from '../shared/storage';
import type {
  HealthResponse,
  ImageAttachment,
  SessionState,
  SolveResponse,
  StudyGuidePreferences,
  StudyMode,
} from '../shared/types';

export function Popup() {
  const [prefs, setPrefs] = useState<StudyGuidePreferences | null>(null);
  const [sessionState, setSessionState] = useState<SessionState>({ enabled: true, sessionVersion: 1 });
  const [health, setHealth] = useState<'checking' | 'ok' | 'error'>('checking');
  const [healthInfo, setHealthInfo] = useState<HealthResponse | null>(null);

  // Strictly transient in-memory state — NEVER persisted to storage
  const [question, setQuestion] = useState('');
  const [image, setImage] = useState<ImageAttachment | null>(null);
  const [result, setResult] = useState<SolveResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const sessionVersionRef = useRef(1);
  const enabledRef = useRef(true);

  const clearTransient = () => {
    setQuestion('');
    setImage(null);
    setResult(null);
    setError(null);
    setLoading(false);
  };

  const applySessionState = (next: SessionState) => {
    const prevEnabled = enabledRef.current;
    enabledRef.current = next.enabled;
    sessionVersionRef.current = next.sessionVersion;
    setSessionState(next);
    setPrefs((prev) => (prev ? { ...prev, enabled: next.enabled } : prev));
    // Clear transient session on OFF or whenever starting a fresh session (OFF -> ON)
    if (!next.enabled || (!prevEnabled && next.enabled)) {
      clearTransient();
    }
  };

  useEffect(() => {
    chrome.runtime
      .sendMessage({ type: 'GET_PREFERENCES' })
      .then((res) => {
        if (res?.ok && res.preferences) {
          setPrefs(res.preferences as StudyGuidePreferences);
        }
        if (res?.ok && res.state) {
          applySessionState(res.state as SessionState);
        }
      })
      .catch(() => {});

    chrome.runtime
      .sendMessage({ type: 'CHECK_HEALTH' })
      .then((res) => {
        if (res?.ok && res.health) {
          setHealth('ok');
          setHealthInfo(res.health as HealthResponse);
        } else {
          setHealth('error');
        }
      })
      .catch(() => setHealth('error'));

    // Real-time sync with Ctrl+Shift+A toggle from service worker
    const onMessage = (message: { type?: string; state?: SessionState }) => {
      if (message?.type === 'SESSION_STATE_CHANGED' && message.state) {
        applySessionState(message.state);
      }
    };
    chrome.runtime.onMessage.addListener(onMessage);

    // Backup sync via storage.onChanged (handles service worker restarts)
    const onStorageChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area !== 'local' || !changes[STORAGE_KEY]) return;
      const nextPrefs = changes[STORAGE_KEY].newValue as StudyGuidePreferences | undefined;
      if (nextPrefs && typeof nextPrefs.enabled === 'boolean' && nextPrefs.enabled !== enabledRef.current) {
        applySessionState({
          enabled: nextPrefs.enabled,
          sessionVersion: sessionVersionRef.current + 1,
        });
      }
    };
    chrome.storage?.onChanged?.addListener(onStorageChanged);

    return () => {
      chrome.runtime.onMessage.removeListener(onMessage);
      chrome.storage?.onChanged?.removeListener(onStorageChanged);
    };
  }, []);

  // Optional in-page bare backtick shortcut when focus is not inside a text input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!prefs?.emergencyBacktickEnabled || !enabledRef.current) return;
      if (e.key !== '`' || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'textarea' || tag === 'input') return;
      e.preventDefault();
      void handleSetEnabled(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleSetEnabled = async (nextEnabled: boolean) => {
    if (!nextEnabled) {
      clearTransient();
    }
    const res = await chrome.runtime
      .sendMessage({ type: 'SET_ENABLED', enabled: nextEnabled })
      .catch(() => null);
    if (res?.ok && res.state) {
      applySessionState(res.state as SessionState);
    } else {
      applySessionState({ enabled: nextEnabled, sessionVersion: sessionVersionRef.current + 1 });
    }
  };

  const handleModeChange = async (mode: StudyMode) => {
    setPrefs((prev) => (prev ? { ...prev, mode } : prev));
    await chrome.runtime.sendMessage({ type: 'SAVE_PREFERENCES', patch: { mode } }).catch(() => {});
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setQuestion(text.trim());
        setError(null);
      }
    } catch {
      setError('Clipboard read was blocked. Press Ctrl+V inside the question box.');
    }
  };

  const handleSubmit = async () => {
    if (!prefs || loading || !enabledRef.current) return;
    if (!question.trim() && !image) {
      setError('Enter a question or attach an image to solve.');
      return;
    }

    const reqVersion = sessionVersionRef.current;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await chrome.runtime.sendMessage({
        type: 'SOLVE_REQUEST',
        sessionVersion: reqVersion,
        payload: {
          mode: prefs.mode,
          question: question.trim(),
          image: image ? { mimeType: image.mimeType, data: image.data } : undefined,
          provider: prefs.provider,
        },
      });

      // Discard late responses if Study Guide was turned OFF or restarted
      if (!enabledRef.current || sessionVersionRef.current !== reqVersion) {
        return;
      }

      if (res?.ok && res.result) {
        setResult(res.result as SolveResponse);
      } else {
        setError(res?.error?.message ?? 'Unable to get an AI response.');
      }
    } catch {
      if (enabledRef.current && sessionVersionRef.current === reqVersion) {
        setError('Failed to communicate with the background service worker.');
      }
    } finally {
      if (sessionVersionRef.current === reqVersion) {
        setLoading(false);
      }
    }
  };

  const handleOpenFloating = async () => {
    if (!enabledRef.current) return;
    await chrome.runtime.sendMessage({ type: 'OPEN_ASSISTANT' }).catch(() => {});
    window.close();
  };

  const activeModeMeta = MODES.find((m) => m.id === (prefs?.mode ?? 'mcq'));
  const isEnabled = sessionState.enabled;

  if (!isEnabled) {
    return (
      <div className="sg-popup">
        <header className="sg-header">
          <div className="sg-brand">
            <span className="sg-brand-dot" style={{ background: '#9AA7B2' }} />
            <span className="sg-brand-name">STUDY GUIDE</span>
          </div>
          <button
            type="button"
            className="sg-power-toggle off"
            aria-pressed={false}
            aria-label="Toggle Study Guide ON"
            onClick={() => handleSetEnabled(true)}
            title="Shortcut: Ctrl+Shift+A"
          >
            <span className="sg-power-dot" />
            OFF
          </button>
        </header>
        <div className="sg-paused-screen">
          <div className="sg-paused-title">Study Guide is OFF</div>
          <p className="sg-paused-desc">
            Active session cleared: temporary questions, answers, and image data were wiped and
            pending requests were cancelled. Press <strong>Ctrl+Shift+A</strong> or toggle ON to
            start a fresh session.
          </p>
          <button
            type="button"
            className="sg-btn-primary"
            onClick={() => handleSetEnabled(true)}
          >
            Turn ON (Fresh Session)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="sg-popup">
      <header className="sg-header">
        <div className="sg-brand">
          <span className="sg-brand-dot" />
          <span className="sg-brand-name">STUDY GUIDE</span>
          <span
            className={`sg-status-pill ${health === 'ok' ? 'ok' : health === 'error' ? 'err' : ''}`}
            title={
              health === 'ok'
                ? `Connected (${healthInfo?.defaultProvider ?? ''})`
                : health === 'error'
                  ? 'Backend unreachable'
                  : 'Checking backend...'
            }
          >
            {health === 'ok' ? 'API Ready' : health === 'error' ? 'API Offline' : 'Checking'}
          </span>
        </div>

        <div className="sg-header-actions">
          <button
            type="button"
            className="sg-power-toggle on"
            aria-pressed={true}
            aria-label="Toggle Study Guide OFF"
            onClick={() => handleSetEnabled(false)}
            title="Deactivate and clear session (Ctrl+Shift+A)"
          >
            <span className="sg-power-dot" />
            ON
          </button>
          <button
            type="button"
            className="sg-btn-xs"
            onClick={handleOpenFloating}
            title="Open floating assistant on current tab"
          >
            Float
          </button>
          <button
            type="button"
            className="sg-btn-xs"
            onClick={() => chrome.runtime.openOptionsPage()}
            title="Settings & Privacy"
          >
            Settings
          </button>
        </div>
      </header>

      <main className="sg-main">
        <ModeSelector value={prefs?.mode ?? 'mcq'} onChange={handleModeChange} />

        <div className="sg-toolbar">
          <div className="sg-toolbar-left">
            <button type="button" className="sg-btn-ghost" onClick={handlePaste}>
              Paste
            </button>
            <ImagePicker image={image} onSelect={setImage} onError={setError} />
          </div>
          <button type="button" className="sg-btn-ghost" onClick={clearTransient}>
            Clear
          </button>
        </div>

        <textarea
          className="sg-textarea"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={activeModeMeta?.description ?? 'Enter your question…'}
          aria-label="Question input"
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleSubmit();
            }
          }}
        />

        <button
          type="button"
          className="sg-btn-primary"
          disabled={loading}
          onClick={() => void handleSubmit()}
        >
          {loading ? 'Processing…' : `Ask AI (${activeModeMeta?.label ?? 'MCQ Only'})`}
        </button>

        {loading && (
          <div className="sg-loading" role="status">
            <span className="sg-spinner" />
            <span>Contacting {prefs?.provider ?? 'AI provider'}…</span>
          </div>
        )}

        {error && (
          <div className="sg-error" role="alert">
            {error}
          </div>
        )}

        {result && <ResponseView result={result} />}

        {!loading && !error && !result && (
          <div className="sg-empty">
            AI-only study companion. No question history is saved.
            <br />
            Press <strong>Ctrl+Enter</strong> to submit, or <strong>Ctrl+Shift+A</strong> to toggle
            ON/OFF.
          </div>
        )}
      </main>

      <footer className="sg-footer">
        <span>No history · {prefs?.provider ?? 'gemini'}</span>
        <span>Toggle: Ctrl+Shift+A</span>
      </footer>
    </div>
  );
}
