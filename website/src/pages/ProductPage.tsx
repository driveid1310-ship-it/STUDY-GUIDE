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
          <span className="kicker">Product Overview</span>
          <h1>Two focused surfaces. One privacy-first backend.</h1>
          <p>
            STUDY GUIDE pairs a lightweight Chrome Manifest V3 extension for in-page study with a
            full-width web workspace at <code>/app</code>. Both share the same AI mode router, image
            validation, and zero-history architecture.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="split-row">
            <div className="split-copy">
              <span className="kicker">Surface 01</span>
              <h3>Web Workspace (<code>/app</code>)</h3>
              <p>
                A distraction-free academic console for desktop and mobile browsers. Paste text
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
            <div className="demo-frame" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="badge badge-accent">Chrome MV3 Extension</span>
                <span className="badge">Ctrl+Shift+A</span>
              </div>
              <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                Single registered keyboard command (<code>toggle-study-guide</code>) toggles the
                extension ON or OFF globally. Switching OFF removes the Shadow-DOM floating
                assistant, cancels pending requests, clears temporary session state, and marks the
                toolbar badge <code>OFF</code>.
              </p>
              <div className="callout callout-warn" style={{ fontSize: 13 }}>
                <strong>Google Docs note:</strong> Google Docs renders document content on a canvas
                element rather than standard DOM text. When direct selection extraction is
                unavailable, STUDY GUIDE detects the canvas editor and prompts you to copy
                (Ctrl+C) and paste into the assistant cleanly.
              </div>
            </div>
            <div className="split-copy">
              <span className="kicker">Surface 02</span>
              <h3>Floating Assistant &amp; Popup</h3>
              <p>
                Isolated inside a Shadow DOM so host website CSS never breaks the assistant UI.
                Drag and resize freely, synchronize ON/OFF state between the toolbar popup and
                keyboard command, and reactivate with a clean fresh session every time.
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
