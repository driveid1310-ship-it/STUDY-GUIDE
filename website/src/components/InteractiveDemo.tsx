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
    <div className="demo-frame">
      <div className="demo-topbar">
        <ModeTabs value={mode} onChange={handleModeChange} ariaLabel="Interactive demonstration mode" />
        <span className="tag-pill tag-pill-warn">Static Sample Preview</span>
      </div>

      <div className="demo-body">
        <div className="demo-pane demo-pane-left">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="micro-label micro-label-red">Select Prompt</span>
            <p style={{ fontSize: 13.5 }}>{modeMeta?.tagline} {modeMeta?.outputStyle}.</p>
          </div>

          <div className="sample-list">
            {samplesForMode.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`sample-btn${activeSample?.id === s.id ? ' active' : ''}`}
                onClick={() => setSelectedId(s.id)}
              >
                <span className="sample-label">{s.subject}</span>
                {s.title}
              </button>
            ))}
          </div>

          {activeSample && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="micro-label">Input Payload</span>
              <div className="demo-prompt-box">{activeSample.prompt}</div>
            </div>
          )}
        </div>

        <div className="demo-pane">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingBottom: 14, borderBottom: '1px solid var(--border-primary)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="tag-pill tag-pill-red">{modeMeta?.label}</span>
              {activeSample?.detectedType && (
                <span className="tag-pill">Detected: {activeSample.detectedType}</span>
              )}
            </div>
            <Link to="/app" className="btn btn-secondary btn-sm">
              Open Live /app →
            </Link>
          </div>

          {activeSample && (
            <div style={{ flex: 1 }}>
              <MarkdownView
                content={activeSample.response}
                isMcq={mode === 'mcq' || activeSample.detectedType === 'mcq'}
              />
            </div>
          )}

          {activeSample && (
            <div className="callout" style={{ fontSize: 13, padding: '12px 16px' }}>
              {activeSample.note} Open{' '}
              <Link to="/app" style={{ color: 'var(--red-bright)', textDecoration: 'underline', textUnderlineOffset: 3 }}>
                /app
              </Link>{' '}
              for real backend inference.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
