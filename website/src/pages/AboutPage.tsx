import { Link, usePageMeta } from '../lib/router';

export function AboutPage() {
  usePageMeta(
    'About — STUDY GUIDE',
    'Product vision and engineering principles behind STUDY GUIDE: honest AI-only assistance for serious students and developers.'
  );

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="kicker">About STUDY GUIDE</span>
          <h1>Built for students who value signal over noise.</h1>
          <p>
            Most study tools wrap a generic chat box in flashy gradients and endless history feeds.
            STUDY GUIDE takes the opposite approach: focused output contracts, clean engineering,
            and strict privacy boundaries.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container-narrow" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          <div>
            <h2 className="section-title" style={{ marginBottom: 12 }}>Our Product Principles</h2>
            <p className="lead">
              Every decision in the repository follows four straightforward rules:
            </p>
          </div>

          <div className="matrix-grid">
            <div className="matrix-cell">
              <span className="matrix-cell-index">01</span>
              <h3>AI-Only, Never Hardcoded</h3>
              <p>No static answer-key databases pretending to be intelligence. Ambiguous prompts are flagged honestly.</p>
            </div>
            <div className="matrix-cell">
              <span className="matrix-cell-index">02</span>
              <h3>Zero Fabricated Claims</h3>
              <p>No invented testimonials, fake user counts, or mock responses disguised as live AI output.</p>
            </div>
            <div className="matrix-cell">
              <span className="matrix-cell-index">03</span>
              <h3>Respect User Attention</h3>
              <p>MCQ mode gives the answer. Code mode gives clean code. Explanation mode teaches the steps. Each mode stays in its lane.</p>
            </div>
            <div className="matrix-cell">
              <span className="matrix-cell-index">04</span>
              <h3>Privacy as Architecture</h3>
              <p>We do not add history databases, analytics trackers, or unnecessary accounts to collect student study data.</p>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <Link to="/app" className="btn btn-primary">Open AI Workspace</Link>
            <Link to="/contact" className="btn btn-secondary">Share Feedback</Link>
          </div>
        </div>
      </section>
    </>
  );
}
