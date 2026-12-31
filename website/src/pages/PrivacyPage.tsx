import { usePageMeta } from '../lib/router';

export function PrivacyPage() {
  usePageMeta(
    'Privacy & Data Handling — STUDY GUIDE',
    'Transparent breakdown of STUDY GUIDE zero-history architecture, storage allowlist, temporary image processing, BYOK trade-offs, and third-party provider retention.'
  );

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="micro-label micro-label-red">01 — Privacy</span>
          <h1>No History. No Content Logs. Clear Disclosures.</h1>
          <p>
            Engineered to minimize retention in both browser and backend — and to state
            third-party AI provider terms plainly.
          </p>
        </div>
      </section>

      <section className="section band-charcoal">
        <div className="container">
          <div className="ruled-grid-2">
            <div className="ruled-cell">
              <span className="micro-index">01 / BROWSER</span>
              <h3>Zero Question History</h3>
              <p>
                Neither <code>/app</code> nor the Chrome extension writes questions, answers, or
                uploaded images to <code>localStorage</code>, <code>sessionStorage</code>, or{' '}
                <code>IndexedDB</code>. Everything stays in memory only.
              </p>
            </div>
            <div className="ruled-cell">
              <span className="micro-index">02 / ALLOWLIST</span>
              <h3>6-Key Extension Storage</h3>
              <p>
                <code>STORAGE_ALLOWLIST</code> strictly strips every key outside:{' '}
                <code>mode</code>, <code>backendUrl</code>, <code>provider</code>,{' '}
                <code>byokKey</code>, <code>enabled</code>, and <code>clientId</code>.
              </p>
            </div>
            <div className="ruled-cell">
              <span className="micro-index">03 / IMAGES</span>
              <h3>Temporary Memory Handling</h3>
              <p>
                Uploaded diagrams are read in memory for the active request and previewed via object
                URLs revoked immediately on replace, clear, or unmount.
              </p>
            </div>
            <div className="ruled-cell">
              <span className="micro-index">04 / LOGGING</span>
              <h3>Redacted Server Logs</h3>
              <p>
                The logger redacts keys like <code>question</code>, <code>answer</code>,{' '}
                <code>prompt</code>, <code>image</code>, <code>body</code>, and API key headers.
                Only anonymous metadata is logged.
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
            workspace, any personal API key you enter stays strictly in tab memory and is forwarded
            via <code>X-Provider-Api-Key</code> — never written to storage or logged. In the Chrome
            extension, optional BYOK keys persist locally inside <code>chrome.storage.local</code>;
            use a scoped key and clear it anytime in Settings.
          </div>
        </div>
      </section>
    </>
  );
}
