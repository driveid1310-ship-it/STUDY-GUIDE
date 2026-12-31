import { WorkspaceIllustration } from '../components/WorkspaceIllustration';
import { Link, usePageMeta } from '../lib/router';

export function ProductPage() {
  usePageMeta(
    'Product — Study Guide',
    'Overview of the Study Guide web workspace and Chrome Manifest V3 extension with single-shortcut Ctrl+Shift+A toggle.'
  );

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="kicker">Product Overview</span>
          <h1>Two calm surfaces. One privacy-first backend.</h1>
          <p>
            Study Guide pairs a lightweight Chrome Manifest V3 extension for in-page study with a
            spacious web desk at <code>/app</code>. Both share the same AI mode router, image
            validation, and zero-history architecture.
          </p>
        </div>
      </section>

      <section className="section band-ivory">
        <div className="container">
          <div className="split-row">
            <div className="split-copy">
              <span className="kicker">Surface I</span>
              <h3>Web Workspace (<code>/app</code>)</h3>
              <p>
                A distraction-free academic desk for desktop and mobile browsers. Paste text
                questions, attach diagrams or screenshots, cancel in-flight requests, and copy
                cleanly formatted answers without leaving your tab.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <Link to="/app" className="btn btn-primary btn-sm">Open Workspace</Link>
                <Link to="/features" className="btn btn-secondary btn-sm">See All Modes</Link>
              </div>
            </div>
            <WorkspaceIllustration />
          </div>

          <div className="split-row">
            <div className="demo-frame" style={{ padding: 26, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <span className="badge badge-burgundy">Chrome MV3 Extension</span>
                <span className="badge">Ctrl+Shift+A</span>
              </div>
              <p style={{ fontSize: 14.5, color: 'var(--espresso-body)' }}>
                The single registered keyboard command (<code>toggle-study-guide</code>) toggles
                the extension ON or OFF globally. Switching OFF removes the Shadow-DOM floating
                assistant, cancels pending requests, clears temporary session state, and marks the
                toolbar badge <code>OFF</code>.
              </p>
              <div className="callout callout-warn" style={{ fontSize: 13.5 }}>
                <strong>Google Docs note:</strong> Google Docs renders document text on a canvas
                element rather than standard DOM nodes. When direct selection extraction is
                unavailable, Study Guide detects the canvas editor and guides you to copy
                (Ctrl+C) and paste into the assistant cleanly.
              </div>
            </div>
            <div className="split-copy">
              <span className="kicker">Surface II</span>
              <h3>Floating Assistant &amp; Popup</h3>
              <p>
                Isolated inside a Shadow DOM so host website styles never interfere with the
                assistant interface. Drag and resize freely, keep ON/OFF state synchronized between
                the popup and shortcut, and reactivate with a clean session every time.
              </p>
              <a
                href="https://github.com/driveid1310-ship-it/STUDY-GUIDE/blob/main/SETUP.md"
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary btn-sm"
                style={{ alignSelf: 'flex-start' }}
              >
                Load Unpacked Extension Guide →
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
