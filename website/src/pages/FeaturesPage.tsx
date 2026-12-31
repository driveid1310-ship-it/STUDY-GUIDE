import { MODES } from '../lib/constants';
import { Link, usePageMeta } from '../lib/router';

const ROMAN = ['I', 'II', 'III', 'IV'];

const CAPABILITIES = [
  {
    code: 'F01',
    title: 'Four Dedicated System Prompts',
    body: 'MCQ Only, Code, Explanation, and Smart modes are enforced server-side in backend/src/prompts.ts so answers match the format you requested.',
  },
  {
    code: 'F02',
    title: 'Diagram & Screenshot Input',
    body: 'Upload PNG, JPEG, WebP, or GIF images up to 4 MB. Previews use temporary object URLs that are revoked on replace, clear, or unmount.',
  },
  {
    code: 'F03',
    title: 'Request Cancellation & Stale Guard',
    body: 'Every request uses AbortController and a monotonic request ID. Aborted or late responses from earlier submissions are safely discarded.',
  },
  {
    code: 'F04',
    title: 'Single-Shortcut Session Toggle',
    body: 'In the Chrome extension, Ctrl+Shift+A (Command+Shift+A on Mac) is the sole registered command. No hidden or conflicting backtick listeners remain.',
  },
  {
    code: 'F05',
    title: 'Multi-Provider Switching',
    body: 'Unified adapter layer supports Google Gemini, Anthropic Claude, and OpenAI. Switch providers via server configuration or optional BYOK.',
  },
  {
    code: 'F06',
    title: 'Safe Syntax-Highlighted Rendering',
    body: 'Responses and fenced code blocks render as pure React JSX with zero dangerouslySetInnerHTML, preventing XSS from untrusted model output.',
  },
];

export function FeaturesPage() {
  usePageMeta(
    'Features — Study Guide',
    'Complete breakdown of Study Guide response modes, image support, cancellation, syntax highlighting, and privacy-first controls.'
  );

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="kicker">Features</span>
          <h1>Every capability designed for precision and restraint.</h1>
          <p>
            No bloated chat feeds, no gamified streaks, no answer-key databases. Just the tools
            needed to solve problems and understand concepts clearly.
          </p>
        </div>
      </section>

      <section className="section band-blush">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Response Modes</span>
            <h2 className="section-title">Four distinct modes of output.</h2>
          </div>
          <div className="editorial-ledger">
            {MODES.map((m, i) => (
              <div key={m.id} className="ledger-row">
                <span className="ledger-index">{ROMAN[i] ?? i + 1}. {m.shortLabel.toUpperCase()}</span>
                <h3 className="ledger-title">{m.label}</h3>
                <div className="ledger-body">
                  <p>{m.description}</p>
                  <span className="ledger-meta">Contract: {m.outputStyle}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section band-ivory">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Engineering Capabilities</span>
            <h2 className="section-title">Built to stay dependable during real study sessions.</h2>
          </div>
          <div className="ruled-grid-2">
            {CAPABILITIES.map((c) => (
              <div key={c.code} className="ruled-cell">
                <span className="ruled-cell-index">{c.code}</span>
                <h3>{c.title}</h3>
                <p>{c.body}</p>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 36 }}>
            <Link to="/app" className="btn btn-primary">
              Test Modes in /app →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
