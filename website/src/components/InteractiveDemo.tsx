import { useMemo, useState } from 'react';
import { DEMO_SAMPLES, MODES } from '../lib/constants';
import { MarkdownView } from '../lib/markdown';
import { Link } from '../lib/router';
import type { StudyMode } from '../lib/types';
import { ModeTabs } from './ModeTabs';

export function InteractiveDemo() {
  const [mode, setMode] = useState<StudyMode>('mcq');

  const samplesForMode = useMemo(
    () => DEMO_SAMPLES.filter((s) => s.mode === mode),
    [mode]
  );

  const [selectedId, setSelectedId] = useState<string>(samplesForMode[0]?.id ?? '');

  const activeSample = useMemo(() => {
    return samplesForMode.find((s) => s.id === selectedId) ?? samplesForMode[0];
  }, [samplesForMode, selectedId]);

  const modeMeta = MODES.find((m) => m.id === mode);

  const handleModeChange = (next: StudyMode) => {
    setMode(next);
    const first = DEMO_SAMPLES.find((s) => s.mode === next);
    if (first) setSelectedId(first.id);
  };

  return (
    <div className="oc-demo-shell">
      <div className="oc-demo-bar">
        <ModeTabs value={mode} onChange={handleModeChange} ariaLabel="Interactive sample mode" />
        <span className="oc-demo-note-badge">Static sample preview</span>
      </div>

      <div className="oc-demo-grid">
        <div className="oc-demo-col oc-demo-col-left">
          <p className="oc-section-copy" style={{ fontSize: 13.5 }}>
            {modeMeta?.tagline} {modeMeta?.outputStyle}.
          </p>

          <div className="oc-demo-samples" role="group" aria-label="Sample questions">
            {samplesForMode.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`oc-demo-sample${activeSample?.id === s.id ? ' active' : ''}`}
                aria-pressed={activeSample?.id === s.id}
                onClick={() => setSelectedId(s.id)}
              >
                <span className="oc-demo-sample-meta">{s.subject}</span>
                <span>{s.title}</span>
              </button>
            ))}
          </div>

          {activeSample && (
            <div className="oc-demo-prompt" aria-label="Sample input prompt">
              {activeSample.prompt}
            </div>
          )}
        </div>

        <div className="oc-demo-col">
          <div className="oc-demo-output-head">
            <div className="oc-demo-output-meta">
              <span>{modeMeta?.label}</span>
              {activeSample?.detectedType && (
                <span className="oc-demo-detected">Detected: {activeSample.detectedType}</span>
              )}
            </div>
            <Link to="/app" className="btn btn-secondary btn-sm">
              Try in /app
            </Link>
          </div>

          {activeSample && (
            <div>
              <MarkdownView
                content={activeSample.response}
                isMcq={mode === 'mcq' || activeSample.detectedType === 'mcq'}
              />
            </div>
          )}

          {activeSample && (
            <div className="oc-demo-footnote">
              {activeSample.note} Open <Link to="/app">/app</Link> to run real requests with your
              connected AI provider.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
