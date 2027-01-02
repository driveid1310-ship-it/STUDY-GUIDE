import {
  type ChangeEvent,
  type DragEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { ModeTabs } from '../components/ModeTabs';
import {
  ApiClientError,
  type ProviderSettingsItem,
  fetchBackendHealth,
  fetchUserSettings,
  solveWithBackend,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import {
  DEFAULT_API_BASE_URL,
  DEMO_SAMPLES,
  MAX_IMAGE_BYTES,
  MAX_QUESTION_CHARS,
  MODES,
  PROVIDERS,
} from '../lib/constants';
import { MarkdownView } from '../lib/markdown';
import { Link, usePageMeta } from '../lib/router';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  type AllowedImageMimeType,
  type HealthResponse,
  type ImagePayload,
  type ProviderId,
  type SolveResponse,
  type StudyMode,
} from '../lib/types';

interface AttachedImage {
  name: string;
  size: number;
  previewUrl: string;
  payload: ImagePayload;
}

type BackendStatus = 'checking' | 'ready' | 'unconfigured' | 'offline';

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Could not read image data.'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AppWorkspacePage() {
  usePageMeta(
    'Workspace (/app) — OCRYX',
    'Live OCRYX AI workspace supporting MCQ, Code, Explanation, and Smart modes with temporary in-memory image upload and zero question history.'
  );

  // Pure in-memory session state (never persisted to browser storage)
  const [mode, setMode] = useState<StudyMode>('mcq');
  const [question, setQuestion] = useState('');
  const [attachedImage, setAttachedImage] = useState<AttachedImage | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const { user, apiBaseUrl: authApiBaseUrl, setApiBaseUrl: setAuthApiBaseUrl } = useAuth();
  const [syncedProviders, setSyncedProviders] = useState<ProviderSettingsItem[]>([]);
  const [settingsUnavailable, setSettingsUnavailable] = useState(false);

  // Connection & settings state (ephemeral BYOK stays in memory only; prefer /settings encrypted vault)
  const [showSettings, setShowSettings] = useState(false);
  const [apiBaseUrl, setApiBaseUrl] = useState(authApiBaseUrl || DEFAULT_API_BASE_URL);
  const [provider, setProvider] = useState<ProviderId>('gemini');
  const [byokKey, setByokKey] = useState('');

  useEffect(() => {
    setAuthApiBaseUrl(apiBaseUrl);
  }, [apiBaseUrl, setAuthApiBaseUrl]);

  useEffect(() => {
    let cancelled = false;
    // Cancel any in-flight request and clear prior account response/error when switching accounts
    requestIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setResult(null);
    setError(null);
    setDemoSampleLabel(null);
    setByokKey('');

    if (!user || !apiBaseUrl) {
      setSyncedProviders([]);
      setSettingsUnavailable(false);
      return;
    }
    setSettingsUnavailable(false);
    fetchUserSettings(apiBaseUrl)
      .then((data) => {
        if (cancelled) return;
        setSyncedProviders(data.providers);
        setProvider(data.defaultProvider);
        setSettingsUnavailable(false);
      })
      .catch(() => {
        if (cancelled) return;
        setSyncedProviders([]);
        setSettingsUnavailable(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.settingsVersion, apiBaseUrl]);

  // Backend health state
  const [backendStatus, setBackendStatus] = useState<BackendStatus>('checking');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthMessage, setHealthMessage] = useState('');

  // Explicit demo toggle (never disguised as live AI)
  const [demoMode, setDemoMode] = useState(false);

  // Request lifecycle state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [result, setResult] = useState<SolveResponse | null>(null);
  const [demoSampleLabel, setDemoSampleLabel] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const previewUrlRef = useRef<string | null>(null);

  const revokePreviewUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  // Cleanup any in-flight request and temporary object URL on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      revokePreviewUrl();
    };
  }, [revokePreviewUrl]);

  const checkHealth = useCallback(async (urlToCheck: string) => {
    if (!urlToCheck.trim()) {
      setBackendStatus('offline');
      setHealth(null);
      setHealthMessage(
        'No backend URL configured. Enter your running OCRYX API URL in Settings (for local development: http://localhost:8787).'
      );
      return;
    }

    setBackendStatus('checking');
    setHealthMessage('');
    try {
      const data = await fetchBackendHealth(urlToCheck);
      setHealth(data);
      if (data.defaultProvider) {
        setProvider(data.defaultProvider);
      }
      if (data.aiConfigured) {
        setBackendStatus('ready');
        setHealthMessage(`Connected to ${data.service} v${data.version}. History stored: false.`);
      } else {
        setBackendStatus('unconfigured');
        setHealthMessage(
          data.allowByok
            ? 'Backend is reachable, but no server AI provider key is configured. Add a server key in .env or enter an in-memory BYOK key in Settings.'
            : 'Backend is reachable, but no AI provider API key is configured on the server.'
        );
      }
    } catch (err) {
      setHealth(null);
      setBackendStatus('offline');
      setHealthMessage(
        err instanceof Error ? err.message : 'Unable to reach the backend API.'
      );
    }
  }, []);

  useEffect(() => {
    void checkHealth(apiBaseUrl);
    // Run only once on mount; manual re-check happens via the button in Settings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAttachFile = async (file: File) => {
    setError(null);

    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as AllowedImageMimeType)) {
      setError({
        code: 'INVALID_IMAGE_TYPE',
        message: 'Unsupported image format. Use PNG, JPEG, WebP, or GIF.',
      });
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setError({
        code: 'IMAGE_TOO_LARGE',
        message: `Image exceeds the ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} MB limit.`,
      });
      return;
    }

    try {
      const base64 = await readFileAsBase64(file);
      revokePreviewUrl();
      const nextUrl = URL.createObjectURL(file);
      previewUrlRef.current = nextUrl;

      setAttachedImage({
        name: file.name,
        size: file.size,
        previewUrl: nextUrl,
        payload: {
          mimeType: file.type as AllowedImageMimeType,
          data: base64,
        },
      });
    } catch (err) {
      setError({
        code: 'IMAGE_READ_ERROR',
        message: err instanceof Error ? err.message : 'Failed to process image file.',
      });
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleAttachFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleAttachFile(file);
  };

  const clearImage = () => {
    revokePreviewUrl();
    setAttachedImage(null);
  };

  const handleCancel = () => {
    requestIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setError({ code: 'CANCELLED', message: 'Request cancelled.' });
  };

  const handleClearSession = () => {
    requestIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setQuestion('');
    clearImage();
    setResult(null);
    setDemoSampleLabel(null);
    setError(null);
    setCopied(false);
  };

  const handleSubmit = async () => {
    setError(null);
    setCopied(false);

    if (demoMode) {
      const sample = DEMO_SAMPLES.find((s) => s.mode === mode) ?? DEMO_SAMPLES[0];
      if (!sample) return;
      setResult(null);
      setDemoSampleLabel(`${sample.subject} — ${sample.title}`);
      setQuestion((prev) => (prev.trim() ? prev : sample.prompt));
      return;
    }

    if (!question.trim() && !attachedImage) {
      setError({
        code: 'VALIDATION_ERROR',
        message: 'Enter a question or attach an image before submitting.',
      });
      return;
    }

    if (question.length > MAX_QUESTION_CHARS) {
      setError({
        code: 'VALIDATION_ERROR',
        message: `Question exceeds ${MAX_QUESTION_CHARS.toLocaleString()} characters.`,
      });
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = ++requestIdRef.current;

    setLoading(true);
    setResult(null);
    setDemoSampleLabel(null);

    try {
      const response = await solveWithBackend({
        baseUrl: apiBaseUrl,
        request: {
          mode,
          question: question.trim(),
          image: attachedImage?.payload,
          provider,
        },
        byokKey: byokKey.trim() || undefined,
        signal: controller.signal,
      });

      // Ignore stale responses from cancelled or superseded requests
      if (reqId !== requestIdRef.current) return;

      setResult(response);
      setLoading(false);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (reqId !== requestIdRef.current) return;

      setLoading(false);
      if (err instanceof ApiClientError) {
        setError({ code: err.code, message: err.message });
      } else {
        setError({
          code: 'UNKNOWN_ERROR',
          message: err instanceof Error ? err.message : 'An unexpected error occurred.',
        });
      }
    }
  };

  const activeDemoSample = demoSampleLabel
    ? DEMO_SAMPLES.find((s) => `${s.subject} — ${s.title}` === demoSampleLabel)
    : null;

  const displayedAnswer = result?.answer ?? activeDemoSample?.response ?? '';

  const handleCopyResponse = async () => {
    if (!displayedAnswer) return;
    try {
      await navigator.clipboard.writeText(displayedAnswer);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const modeMeta = MODES.find((m) => m.id === mode);

  const hasSyncedConnection = syncedProviders.some((p) => p.connected);

  const statusBadge = (() => {
    if (demoMode) return <span className="tag-pill tag-pill-warn">Demo Mode (Sample Data)</span>;
    if (backendStatus === 'ready' || (user && hasSyncedConnection)) {
      return <span className="tag-pill tag-pill-ok">Live Backend Ready</span>;
    }
    if (backendStatus === 'unconfigured') return <span className="tag-pill tag-pill-warn">Provider Key Missing</span>;
    if (backendStatus === 'checking') return <span className="tag-pill">Checking Backend…</span>;
    return <span className="tag-pill tag-pill-danger">Backend Offline</span>;
  })();

  return (
    <section className="section band" style={{ borderTop: 'none', paddingBlock: '40px 84px' }}>
      <div className="container">
        <div className="workspace-header">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
              <h1 style={{ fontSize: 'clamp(2rem, 3.2vw, 2.75rem)', color: 'var(--text-primary)' }}>
                AI Study Workspace
              </h1>
              {statusBadge}
            </div>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Temporary in-memory session · No question, answer, or image history is stored.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <Link to="/settings" className="btn btn-secondary btn-sm">
              {user ? 'API Settings' : 'Sign In / API Keys'}
            </Link>
            <button
              type="button"
              className={`btn btn-sm ${demoMode ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setDemoMode((prev) => !prev);
                setError(null);
                setResult(null);
                setDemoSampleLabel(null);
              }}
            >
              {demoMode ? 'Exit Sample Demo' : 'Browse Sample Demo'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              aria-expanded={showSettings}
              onClick={() => setShowSettings((prev) => !prev)}
            >
              {showSettings ? 'Hide Settings' : 'Settings'}
            </button>
          </div>
        </div>

        {/* Active Account & AI Provider Connection Status */}
        {user && (
          <div
            style={{
              marginBottom: 20,
              padding: '14px 18px',
              border: '1px solid var(--border-primary)',
              background: 'var(--bg-charcoal)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
            aria-label="Active account AI provider connection status"
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                Active Account · Default: {provider.toUpperCase()}
              </span>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                {user.name} <span style={{ fontWeight: 400, color: 'var(--text-secondary)' }}>({user.email})</span>
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              {PROVIDERS.map((p) => {
                const sp = syncedProviders.find((item) => item.id === p.id);
                const state = settingsUnavailable
                  ? 'unavailable'
                  : sp?.status === 'invalid'
                    ? 'invalid'
                    : sp?.connected
                      ? 'connected'
                      : 'missing';
                const pillClass =
                  state === 'connected'
                    ? 'tag-pill tag-pill-ok'
                    : state === 'invalid'
                      ? 'tag-pill tag-pill-danger'
                      : 'tag-pill';
                const label =
                  state === 'connected'
                    ? `${p.label}: Connected${sp?.keyHint ? ` (${sp.keyHint})` : ''}`
                    : state === 'invalid'
                      ? `${p.label}: Invalid`
                      : state === 'unavailable'
                        ? `${p.label}: Unavailable`
                        : `${p.label}: Missing`;
                return (
                  <span key={p.id} className={pillClass}>
                    {label}
                  </span>
                );
              })}
              <Link to="/settings" className="btn btn-secondary btn-sm">
                Manage
              </Link>
            </div>
          </div>
        )}

        {/* Honest backend status notice when not ready */}
        {!demoMode && (backendStatus === 'offline' || backendStatus === 'unconfigured') && (
          <div
            className={`callout ${backendStatus === 'offline' ? 'callout-danger' : 'callout-warn'}`}
            style={{
              marginBottom: 20,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div>
              <strong>
                {backendStatus === 'offline'
                  ? 'Live backend unavailable:'
                  : 'Server AI credentials not configured:'}
              </strong>{' '}
              {healthMessage}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowSettings(true)}
              >
                Configure API / BYOK
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setDemoMode(true);
                  setError(null);
                }}
              >
                Open Labelled Demo Mode
              </button>
            </div>
          </div>
        )}

        {/* Settings drawer */}
        {showSettings && (
          <div className="settings-drawer" aria-label="Workspace connection settings">
            <div>
              <label htmlFor="ws-api-url" className="field-label" style={{ marginBottom: 6 }}>
                Backend API URL
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="ws-api-url"
                  type="url"
                  className="text-input"
                  placeholder="http://localhost:8787"
                  value={apiBaseUrl}
                  onChange={(e) => setApiBaseUrl(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void checkHealth(apiBaseUrl)}
                >
                  Test
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="ws-provider" className="field-label" style={{ marginBottom: 6 }}>
                AI Provider
              </label>
              <select
                id="ws-provider"
                className="select-input"
                value={provider}
                onChange={(e) => setProvider(e.target.value as ProviderId)}
              >
                {PROVIDERS.map((p) => {
                  const synced = syncedProviders.find((sp) => sp.id === p.id);
                  const status = health?.providers.find((hp) => hp.id === p.id);
                  const labelSuffix = synced?.connected
                    ? ` (synced ${synced.keyHint ?? 'key'})`
                    : status?.configured
                      ? ' (server key)'
                      : ' (not connected)';
                  return (
                    <option key={p.id} value={p.id}>
                      {p.label}{labelSuffix}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label htmlFor="ws-byok" className="field-label" style={{ marginBottom: 6 }}>
                Optional BYOK Key (memory only)
              </label>
              <input
                id="ws-byok"
                type="password"
                autoComplete="off"
                className="text-input"
                placeholder="Never saved to storage"
                value={byokKey}
                onChange={(e) => setByokKey(e.target.value)}
              />
            </div>
          </div>
        )}

        <div style={{ marginBottom: 20, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <ModeTabs value={mode} onChange={(next) => { setMode(next); setDemoSampleLabel(null); }} />
          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            {modeMeta?.tagline} — {modeMeta?.outputStyle}
          </span>
        </div>

        <div className="workspace-grid">
          {/* Input Panel */}
          <div className="workspace-panel">
            <div>
              <label htmlFor="ws-question" className="field-label" style={{ marginBottom: 8 }}>
                <span>Question or Prompt</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-muted)' }}>
                  {question.length.toLocaleString()} / {MAX_QUESTION_CHARS.toLocaleString()}
                </span>
              </label>
              <textarea
                id="ws-question"
                className="text-area"
                placeholder="Paste an MCQ, ask for code, request a step-by-step explanation, or drop a study diagram below… (Ctrl+Enter to submit)"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !loading) {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
              />
            </div>

            {/* Image dropzone */}
            <div
              className={`dropzone${isDragging ? ' dragging' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
            >
              <span>Attach diagram or screenshot (PNG, JPEG, WebP, GIF · max 4 MB)</span>
              <input
                ref={fileInputRef}
                type="file"
                accept={ALLOWED_IMAGE_MIME_TYPES.join(',')}
                onChange={handleFileChange}
                className="sr-only"
                aria-label="Upload study image"
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Choose Image
              </button>
            </div>

            {attachedImage && (
              <div className="image-preview-wrap">
                <img
                  src={attachedImage.previewUrl}
                  alt={`Preview of ${attachedImage.name}`}
                  className="image-preview-thumb"
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {attachedImage.name}
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    {attachedImage.payload.mimeType} · {formatBytes(attachedImage.size)} · memory only
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={clearImage}
                >
                  Remove
                </button>
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {loading ? (
                  <button type="button" className="btn btn-danger" onClick={handleCancel}>
                    Cancel Request
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleSubmit()}
                  >
                    {demoMode ? 'Show Sample Response' : `Solve (${modeMeta?.shortLabel})`}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleClearSession}
                >
                  Clear Session
                </button>
              </div>
            </div>
          </div>

          {/* Output Panel */}
          <div className="workspace-panel">
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>Response</span>
                {result && (
                  <span className="tag-pill tag-pill-red">
                    {result.provider} · {result.accessMode}
                  </span>
                )}
                {result?.detectedType && (
                  <span className="tag-pill">Detected: {result.detectedType}</span>
                )}
                {activeDemoSample && (
                  <span className="tag-pill tag-pill-warn">Sample Demo (Not Live AI)</span>
                )}
              </div>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleCopyResponse}
                disabled={!displayedAnswer}
              >
                {copied ? 'Copied' : 'Copy Response'}
              </button>
            </div>

            {error && (
              <div className="callout callout-danger" role="alert">
                <strong style={{ display: 'block', marginBottom: 4 }}>
                  {error.code === 'CANCELLED' ? 'Cancelled' : `Error (${error.code})`}
                </strong>
                {error.message}
              </div>
            )}

            {loading && (
              <div className="workspace-response-empty" role="status" aria-live="polite">
                <div className="spinner" aria-hidden="true" />
                <div style={{ fontWeight: 600, color: 'var(--text)' }}>
                  Waiting for {provider} ({modeMeta?.label})…
                </div>
                <div style={{ fontSize: 13 }}>
                  Press Cancel anytime to abort and clear this request.
                </div>
              </div>
            )}

            {!loading && !error && !displayedAnswer && (
              <div className="workspace-response-empty">
                <div style={{ fontWeight: 600, color: 'var(--text)' }}>
                  {demoMode ? 'Sample Demo Ready' : 'Ready for your question'}
                </div>
                <div style={{ fontSize: 13, maxWidth: 320 }}>
                  {demoMode
                    ? 'Click "Show Sample Response" to inspect a clearly labelled static demonstration for the selected mode.'
                    : 'Type a prompt or attach a study diagram on the left, then submit to query your configured backend.'}
                </div>
              </div>
            )}

            {!loading && displayedAnswer && (
              <div style={{ paddingTop: 4 }}>
                <MarkdownView
                  content={displayedAnswer}
                  isMcq={
                    (result?.mode ?? activeDemoSample?.mode) === 'mcq' ||
                    (result?.detectedType ?? activeDemoSample?.detectedType) === 'mcq'
                  }
                />

                {result && (
                  <div
                    style={{
                      marginTop: 18,
                      paddingTop: 12,
                      borderTop: '1px solid var(--border)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '8px 18px',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11.5,
                      color: 'var(--text-muted)',
                    }}
                  >
                    <span>Model: {result.model}</span>
                    <span>
                      Daily quota: {result.quota.dailyUsed}/{result.quota.dailyLimit}
                    </span>
                    {result.usage?.inputTokens !== undefined && (
                      <span>Tokens: {result.usage.inputTokens} in / {result.usage.outputTokens ?? 0} out</span>
                    )}
                  </div>
                )}

                {activeDemoSample && (
                  <div className="callout callout-warn" style={{ marginTop: 16, fontSize: 12.5 }}>
                    <strong>Static sample demonstration:</strong> This response is pre-written
                    sample content from <code>{demoSampleLabel}</code> — it did not come from a
                    live AI provider.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
