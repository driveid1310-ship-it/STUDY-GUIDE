import { CodeBlock } from '../components/CodeBlock';
import { usePageMeta } from '../lib/router';

export function TechnologyPage() {
  usePageMeta(
    'Technology & Architecture — Study Guide',
    'System architecture, API contracts, security middleware, and multi-provider adapters powering Study Guide.'
  );

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="kicker">Technology &amp; Architecture</span>
          <h1>Transparent engineering from browser to provider.</h1>
          <p>
            A TypeScript monorepo with strict separation across <code>backend/</code>,{' '}
            <code>extension/</code>, and <code>website/</code>. All AI calls flow through a
            hardened Node.js, Express, and Zod API layer.
          </p>
        </div>
      </section>

      <section className="section band-ivory">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Request Pipeline</span>
            <h2 className="section-title">How a question moves through the system.</h2>
          </div>
          <CodeBlock
            language="text"
            code={`Web Workspace (/app)  |  Chrome MV3 Extension (Popup / Floating Assistant)
            |
            v  POST /api/solve  (Cache-Control: no-store)
Express API + Helmet + Strict CORS + Zod Schema Validation
            |
            v  In-Memory Rate Limiter & Daily Quota (SHA-256 hashed client key)
Mode Router  (mcq | code | explanation | smart)
            |
            v  Unified Provider Adapter
Google Gemini  |  Anthropic Claude  |  OpenAI
            |
            v  Structured JSON Response (not logged, not persisted)`}
          />
        </div>
      </section>

      <section className="section band-blush">
        <div className="container">
          <div className="section-header">
            <span className="kicker">API Endpoints</span>
            <h2 className="section-title">Minimal, well-typed surface area.</h2>
          </div>
          <div className="spec-table-wrap">
            <table className="spec-table">
              <thead>
                <tr>
                  <th>Method &amp; Route</th>
                  <th>Purpose</th>
                  <th>Privacy / Security</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><code>GET /api/health</code></td>
                  <td>Reports service status, configured providers, <code>allowByok</code>, and <code>historyStored: false</code>.</td>
                  <td>No secrets exposed; <code>no-store</code> headers.</td>
                </tr>
                <tr>
                  <td><code>GET /api/providers</code></td>
                  <td>Lists supported AI providers, default models, and image capability flags.</td>
                  <td>Boolean configuration flags only.</td>
                </tr>
                <tr>
                  <td><code>POST /api/solve</code></td>
                  <td>Validates question/image payload, checks quota, routes to mode prompt and provider adapter.</td>
                  <td>Zod validation, 4 MB image cap, optional <code>X-Provider-Api-Key</code> header, redacted logging.</td>
                </tr>
                <tr>
                  <td><code>GET /api/usage</code></td>
                  <td>Returns remaining daily quota snapshot for the hashed client identifier.</td>
                  <td>Stores integer counters only — never prompt content.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section band-wine">
        <div className="container">
          <div className="section-header">
            <span className="kicker kicker-light">Security Hardening</span>
            <h2 className="section-title">Defensive defaults across every layer.</h2>
          </div>
          <div className="arch-pipeline" style={{ marginTop: 0, borderTop: 'none', paddingTop: 0 }}>
            <div className="arch-stage">
              <span className="arch-stage-num">SEC 01</span>
              <h3>Strict CORS Policy</h3>
              <p>Allows explicitly configured origins and valid 32-char <code>chrome-extension://</code> IDs. Localhost only outside production.</p>
            </div>
            <div className="arch-stage">
              <span className="arch-stage-num">SEC 02</span>
              <h3>Helmet &amp; No-Store</h3>
              <p>Removes <code>x-powered-by</code> and sets <code>Cache-Control: no-store, no-cache, must-revalidate, private</code> on all <code>/api</code> routes.</p>
            </div>
            <div className="arch-stage">
              <span className="arch-stage-num">SEC 03</span>
              <h3>Zod Validation</h3>
              <p>Enforces question limits, allowed image MIME types (<code>png/jpeg/webp/gif</code>), base64 format checks, and model ID allowlist regex.</p>
            </div>
            <div className="arch-stage">
              <span className="arch-stage-num">SEC 04</span>
              <h3>Clean Dependencies</h3>
              <p>Verified with <code>npm audit</code> and enforced in GitHub Actions CI (<code>--omit=dev --audit-level=high</code>).</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
