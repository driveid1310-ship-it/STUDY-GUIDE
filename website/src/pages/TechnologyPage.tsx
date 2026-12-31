import { CodeBlock } from '../components/CodeBlock';
import { usePageMeta } from '../lib/router';

export function TechnologyPage() {
  usePageMeta(
    'Technology & Architecture — STUDY GUIDE',
    'System architecture, API contracts, security middleware, and multi-provider adapters powering STUDY GUIDE.'
  );

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="micro-label micro-label-red">01 — Technology</span>
          <h1>Transparent Architecture. Zero Hidden State.</h1>
          <p>
            A TypeScript monorepo cleanly split across <code>backend/</code>,{' '}
            <code>extension/</code>, and <code>website/</code>. All AI calls flow through a
            hardened Express + Zod API layer.
          </p>
        </div>
      </section>

      <section className="section band-charcoal">
        <div className="container">
          <div className="section-bar">
            <span className="micro-label">02 — Request Pipeline</span>
            <span className="micro-index">END-TO-END FLOW</span>
          </div>
          <CodeBlock
            language="text"
            code={`Web Workspace (/app)  |  Chrome MV3 Extension (Popup / Floating Assistant)
            |
            v  POST /api/solve  (Cache-Control: no-store)
Express API + Helmet + Strict CORS + Zod Validation + Client Abort Propagation
            |
            v  In-Memory Rate Limiter & Daily Quota (SHA-256 hashed client key)
Mode Router  (mcq | code | explanation | smart)
            |
            v  Unified Provider Adapter (safe JSON parsing + timeout guard)
Google Gemini  |  Anthropic Claude  |  OpenAI
            |
            v  Structured JSON Response (not logged, not persisted)`}
          />
        </div>
      </section>

      <section className="section band">
        <div className="container">
          <div className="section-bar">
            <span className="micro-label">03 — API Surface</span>
            <span className="micro-index">04 ENDPOINTS</span>
          </div>
          <div className="spec-table-wrap">
            <table className="spec-table">
              <thead>
                <tr>
                  <th>Method &amp; Route</th>
                  <th>Purpose</th>
                  <th>Security &amp; Privacy</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><code>GET /api/health</code></td>
                  <td>Service status, configured providers, <code>allowByok</code>, and <code>historyStored: false</code>.</td>
                  <td>No secrets exposed; <code>no-store</code> headers.</td>
                </tr>
                <tr>
                  <td><code>GET /api/providers</code></td>
                  <td>Lists supported AI providers, default models, and image capability flags.</td>
                  <td>Boolean configuration flags only.</td>
                </tr>
                <tr>
                  <td><code>POST /api/solve</code></td>
                  <td>Validates payload, checks quota, routes to mode prompt and provider adapter.</td>
                  <td>Zod validation, 4 MB cap, client abort propagation, redacted logging.</td>
                </tr>
                <tr>
                  <td><code>GET /api/usage</code></td>
                  <td>Returns remaining daily quota snapshot for the hashed client identifier.</td>
                  <td>Integer counters only — zero prompt content.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section band-wine">
        <div className="container">
          <div className="section-bar">
            <span className="micro-label micro-label-red">04 — Security Hardening</span>
            <span className="micro-index">DEFENSIVE DEFAULTS</span>
          </div>
          <div className="arch-pipeline">
            <div className="arch-stage">
              <span className="micro-index">SEC 01</span>
              <h3>Strict CORS</h3>
              <p>Allows explicitly configured origins and 32-char <code>chrome-extension://</code> IDs. Localhost only outside production.</p>
            </div>
            <div className="arch-stage">
              <span className="micro-index">SEC 02</span>
              <h3>No-Store Headers</h3>
              <p>Removes <code>x-powered-by</code> and sets <code>Cache-Control: no-store, no-cache, must-revalidate, private</code> on <code>/api</code>.</p>
            </div>
            <div className="arch-stage">
              <span className="micro-index">SEC 03</span>
              <h3>Malformed JSON Guard</h3>
              <p>Converts non-JSON provider bodies into clean <code>502 PROVIDER_MALFORMED_RESPONSE</code> responses.</p>
            </div>
            <div className="arch-stage">
              <span className="micro-index">SEC 04</span>
              <h3>Zero Vulnerabilities</h3>
              <p>Enforced continuously in GitHub Actions via <code>npm audit --omit=dev --audit-level=high</code>.</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
