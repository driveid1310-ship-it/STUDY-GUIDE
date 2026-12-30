import { useEffect, useState } from 'react';
import { ImagePicker } from '../components/ImagePicker';
import { ModeSelector } from '../components/ModeSelector';
import { ResponseView } from '../components/ResponseView';
import { MODES } from '../shared/constants';
import type {
  HealthResponse,
  ImageAttachment,
  SolveResponse,
  StudyGuidePreferences,
  StudyMode,
} from '../shared/types';

export function Popup() {
  const [prefs, setPrefs] = useState<StudyGuidePreferences | null>(null);
  const [health, setHealth] = useState<'checking' | 'ok' | 'error'>('checking');
  const [healthInfo, setHealthInfo] = useState<HealthResponse | null>(null);

  // Strictly transient in-memory state — NEVER persisted to storage
  const [question, setQuestion] = useState('');
  const [image, setImage] = useState<ImageAttachment | null>(null);
  const [result, setResult] = useState<SolveResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    chrome.runtime.sendMessage({ type: 'GET_PREFERENCES' }).then((res) => {
      if (res?.ok) setPrefs(res.preferences as StudyGuidePreferences);
    }).catch(() => {});

    chrome.runtime.sendMessage({ type: 'CHECK_HEALTH' }).then((res) => {
      if (res?.ok && res.health) {
        setHealth('ok');
        setHealthInfo(res.health as HealthResponse);
      } else {
        setHealth('error');
      }
    }).catch(() => setHealth('error'));
  }, []);

  // Emergency close via bare backtick key when focus is not inside a text input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!prefs?.emergencyBacktickEnabled) return;
      if (e.key !== '`' || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'textarea' || tag === 'input') return;
      e.preventDefault();
      handleEmergencyClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const clearTransient = () => {
    setQuestion('');
    setImage(null);
    setResult(null);
    setError(null);
    setLoading(false);
  };

  const handleEmergencyClose = async () => {
    clearTransient();
    await chrome.runtime.sendMessage({ type: 'EMERGENCY_CLOSE' }).catch(() => {});
    setPrefs((prev) => (prev ? { ...prev, sessionActive: false } : prev));
    window.close();
  };

  const handleReactivate = async () => {
    const res = await chrome.runtime.sendMessage({ type: 'REACTIVATE_SESSION' });
    if (res?.ok) setPrefs(res.preferences as StudyGuidePreferences);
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
    if (!prefs || loading) return;
    if (!question.trim() && !image) {
      setError('Enter a question or attach an image to solve.');
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await chrome.runtime.sendMessage({
        type: 'SOLVE_REQUEST',
        payload: {
          mode: prefs.mode,
          question: question.trim(),
          image: image ? { mimeType: image.mimeType, data: image.data } : undefined,
          provider: prefs.provider,
        },
      });
      if (res?.ok && res.result) {
        setResult(res.result as SolveResponse);
      } else {
        setError(res?.error?.message ?? 'Unable to get an AI response.');
      }
    } catch {
      setError('Failed to communicate with the background service worker.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenFloating = async () => {
    await chrome.runtime.sendMessage({ type: 'OPEN_ASSISTANT' }).catch(() => {});
    window.close();
  };

  const activeModeMeta = MODES.find((m) => m.id === (prefs?.mode ?? 'mcq'));

  if (prefs && !prefs.sessionActive) {
    return (
      <div className="sg-popup">
        <header className="sg-header">
          <div className="sg-brand">
            <span className="sg-brand-dot" style={{ background: '#9AA7B2' }} />
            <span className="sg-brand-name">STUDY GUIDE</span>
          </div>
          <span className="sg-status-pill">Paused</span>
        </header>
        <div className="sg-paused-screen">
          <div className="sg-paused-title">Session Closed</div>
          <p className="sg-paused-desc">
            Emergency Close cleared all temporary questions, answers, and image data and paused the
            active session. Reactivate when you are ready to study again.
          </p>
          <button type="button" className="sg-btn-primary" onClick={handleReactivate}>
            Reactivate Study Guide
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
              handleSubmit();
            }
          }}
        />

        <button
          type="button"
          className="sg-btn-primary"
          disabled={loading}
          onClick={handleSubmit}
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
            Press <strong>Ctrl+Enter</strong> to submit, or <strong>Alt+Shift+E</strong> for
            emergency close.
          </div>
        )}
      </main>

      <footer className="sg-footer">
        <span>No history · {prefs?.provider ?? 'gemini'}</span>
        <button
          type="button"
          className="sg-btn-xs sg-btn-danger-ghost"
          onClick={handleEmergencyClose}
          title="Close, cancel requests, and wipe temporary data"
        >
          Emergency Close
        </button>
      </footer>
    </div>
  );
}
