import { MODES } from '../lib/constants';
import { Link, usePageMeta } from '../lib/router';

const CAPABILITIES = [
  {
    code: 'F01',
    title: 'Four System Prompts',
    body: 'MCQ Only, Code, Explanation, and Smart modes are enforced server-side in backend/src/prompts.ts.',
  },
  {
    code: 'F02',
    title: 'Diagram & Image Input',
    body: 'Upload PNG, JPEG, WebP, or GIF images up to 4 MB. Object URLs are revoked immediately on replace, clear, or unmount.',
  },
  {
    code: 'F03',
    title: 'Cancel & Stale Guard',
    body: 'AbortController propagates cancellation end-to-end and monotonic request IDs discard late responses.',
  },
  {
    code: 'F04',
    title: 'Single-Shortcut Toggle',
    body: 'Ctrl+Shift+A is the sole registered Chrome MV3 command. Legacy backtick and conflicting shortcuts are removed.',
  },
  {
    code: 'F05',
    title: 'Multi-Provider Layer',
    body: 'Unified adapter supports Google Gemini, Anthropic Claude, and OpenAI in owner-funded or BYOK modes.',
  },
  {
    code: 'F06',
    title: 'Safe JSX Rendering',
    body: 'Markdown and syntax-highlighted code blocks render as pure React JSX with zero dangerouslySetInnerHTML.',
  },
];

export function FeaturesPage() {
  usePageMeta(
    'Features — STUDY GUIDE',
    'Complete breakdown of STUDY GUIDE response modes, image support, cancellation, syntax highlighting, and privacy-first controls.'
  );

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="micro-label micro-label-red">01 — Features</span>
          <h1>Built for Speed, Precision, and Restraint.</h1>
          <p>
            No bloated chat history, no gamified streaks, no hardcoded answer-key databases. Only
            the engineering needed to solve questions accurately.
          </p>
        </div>
      </section>

      <section className="section band-charcoal">
        <div className="container">
          <div className="section-bar">
            <span className="micro-label">02 — Response Modes</span>
            <span className="micro-index">04 CONTRACTS</span>
          </div>
          <div className="archive-list">
            {MODES.map((m, i) => (
              <div key={m.id} className="archive-row">
                <span className="archive-row-num">0{i + 1}</span>
                <span className="archive-row-title">{m.label}</span>
                <span className="archive-row-desc">{m.description}</span>
                <span className="tag-pill tag-pill-red">{m.shortLabel}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section band">
        <div className="container">
          <div className="section-bar">
            <span className="micro-label">03 — Engineering Capabilities</span>
            <span className="micro-index">F01 — F06</span>
          </div>
          <div className="ruled-grid-2">
            {CAPABILITIES.map((c) => (
              <div key={c.code} className="ruled-cell">
                <span className="micro-index">{c.code}</span>
                <h3>{c.title}</h3>
                <p>{c.body}</p>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 36 }}>
            <Link to="/app" className="btn btn-primary">
              Test Modes in /app
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
