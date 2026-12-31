import { WorkspaceIllustration } from '../components/WorkspaceIllustration';
import { Link, usePageMeta } from '../lib/router';

export function ProductPage() {
  usePageMeta(
    'Product — STUDY GUIDE',
    'Overview of the STUDY GUIDE web workspace and Chrome Manifest V3 extension with single-shortcut Ctrl+Shift+A toggle.'
  );

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="micro-label micro-label-red">01 — Product</span>
          <h1>Two Surfaces. One Privacy-First Engine.</h1>
          <p>
            Study Guide pairs a full-width web desk at <code>/app</code> with a Shadow-DOM Chrome
            Manifest V3 extension. Both share the same mode router, image validation, and
            zero-history backend.
          </p>
        </div>
      </section>

      <section className="section band-charcoal">
        <div className="container">
          <div className="section-bar">
            <span className="micro-label">02 — Platform Surfaces</span>
            <span className="micro-index">WEB + EXTENSION</span>
          </div>

          <div className="bento-3" style={{ marginBottom: 40 }}>
            <div className="bento-cell">
              <span className="micro-label micro-label-red">Surface 01</span>
              <h2 className="section-title" style={{ fontSize: '2.4rem' }}>Web Workspace (/app)</h2>
              <p style={{ fontSize: 14.5 }}>
                Distraction-free desk for desktop and mobile browsers. Paste questions, drop study
                diagrams, cancel in-flight requests, and copy clean formatted answers.
              </p>
              <div style={{ marginTop: 'auto', paddingTop: 12 }}>
                <Link to="/app" className="btn btn-primary btn-sm">Open /app</Link>
              </div>
            </div>

            <div className="bento-cell">
              <span className="micro-label micro-label-red">Surface 02</span>
              <h2 className="section-title" style={{ fontSize: '2.4rem' }}>Chrome Extension</h2>
              <p style={{ fontSize: 14.5 }}>
                Sole registered command <code>Ctrl+Shift+A</code> toggles the extension ON or OFF
                globally. Switching OFF removes the assistant UI, aborts pending calls, clears
                temporary state, and sets the badge to <code>OFF</code>.
              </p>
              <div className="callout callout-warn" style={{ fontSize: 13 }}>
                <strong>Google Docs note:</strong> Google Docs renders text on a canvas. When direct
                extraction is unavailable, Study Guide displays a manual <code>Ctrl+C</code>{' '}
                copy/paste fallback.
              </div>
            </div>

            <div className="bento-cell">
              <div className="meta-stack">
                <div className="meta-stack-item">
                  <span className="meta-stack-key">Manifest</span>
                  <span className="meta-stack-val">Chrome Manifest V3</span>
                </div>
                <div className="meta-stack-item">
                  <span className="meta-stack-key">Shortcut</span>
                  <span className="meta-stack-val">Ctrl+Shift+A (Command+Shift+A Mac)</span>
                </div>
                <div className="meta-stack-item">
                  <span className="meta-stack-key">Isolation</span>
                  <span className="meta-stack-val">Shadow DOM + strict CSP</span>
                </div>
              </div>
            </div>
          </div>

          <div style={{ maxWidth: 460 }}>
            <WorkspaceIllustration />
          </div>
        </div>
      </section>
    </>
  );
}
