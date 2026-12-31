import { usePageMeta } from '../lib/router';

export function PrivacyPage() {
  usePageMeta(
    'Privacy & Data Handling — Study Guide',
    'Transparent breakdown of Study Guide zero-history architecture, storage allowlist, temporary image processing, BYOK trade-offs, and third-party provider retention.'
  );

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="kicker">Privacy &amp; Data Handling</span>
          <h1>No question history. No answer logs. Clear disclosures.</h1>
          <p>
            Study Guide is engineered to minimize data retention in both the browser and the
            backend — and to speak plainly about third-party AI provider policies.
          </p>
        </div>
      </section>

      <section className="section band-ivory">
        <div className="container">
          <div className="ruled-grid-2">
            <div className="ruled-cell">
              <span className="ruled-cell-index">01 / BROWSER</span>
              <h3>Zero Question or Answer History</h3>
              <p>
                Neither the web workspace (<code>/app</code>) nor the Chrome extension writes
                questions, answers, or uploaded images to <code>localStorage</code>,{' '}
                <code>sessionStorage</code>, or <code>IndexedDB</code>. Everything lives in active
                memory only and is cleared on reset or close.
              </p>
            </div>
            <div className="ruled-cell">
              <span className="ruled-cell-index">02 / EXTENSION ALLOWLIST</span>
              <h3>Only 6 Keys Permitted in Chrome Storage</h3>
              <p>
                <code>STORAGE_ALLOWLIST</code> strictly strips every key outside:{' '}
                <code>mode</code>, <code>backendUrl</code>, <code>provider</code>,{' '}
                <code>byokKey</code>, <code>enabled</code>, and <code>clientId</code>.
              </p>
            </div>
            <div className="ruled-cell">
              <span className="ruled-cell-index">03 / IMAGES</span>
              <h3>Temporary In-Memory Image Handling</h3>
              <p>
                Uploaded study diagrams are read directly in memory, encoded for the active request,
                and previewed via temporary object URLs that are revoked immediately when replaced,
                cleared, or unmounted.
              </p>
            </div>
            <div className="ruled-cell">
              <span className="ruled-cell-index">04 / BACKEND LOGGING</span>
              <h3>Content-Redacted Structured Logs</h3>
              <p>
                The server logger explicitly redacts keys like <code>question</code>,{' '}
                <code>answer</code>, <code>prompt</code>, <code>image</code>, <code>body</code>, and
                API key headers. Only non-content metadata (latency, token counts, mode, hashed
                client key) is recorded.
              </p>
            </div>
          </div>

          <div className="callout callout-warn" style={{ marginTop: 32 }}>
            <strong>Third-party AI provider retention disclosure:</strong> Study Guide itself does
            not store your questions, answers, or images. However, when you submit a query, that
            payload is sent to your selected AI provider (<strong>Google Gemini</strong>,{' '}
            <strong>Anthropic</strong>, or <strong>OpenAI</strong>) to generate a response.
            Processing and retention by those services are governed by their respective API terms
            and privacy policies.
          </div>

          <div className="callout" style={{ marginTop: 16 }}>
            <strong>Bring Your Own Key (BYOK) trade-off:</strong> In the <code>/app</code> web
            workspace, any personal API key you enter is kept strictly in tab memory and sent via
            the <code>X-Provider-Api-Key</code> header for your request only — it is never written
            to browser storage or logged by the backend. In the Chrome extension, optional BYOK keys
            are stored locally in your browser&apos;s <code>chrome.storage.local</code> so they
            persist across sessions; use a scoped key and clear it anytime in Settings.
          </div>
        </div>
      </section>
    </>
  );
}
