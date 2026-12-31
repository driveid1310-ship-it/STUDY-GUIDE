import { Link, usePageMeta } from '../lib/router';

export function AboutPage() {
  usePageMeta(
    'About — Study Guide',
    'Product vision and editorial principles behind Study Guide: honest AI-only assistance for serious students and developers.'
  );

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="kicker">About Study Guide</span>
          <h1>Built for readers and thinkers who value clarity over spectacle.</h1>
          <p>
            Most study tools dress a generic chat box in neon gradients and endless history feeds.
            Study Guide takes a calmer path: disciplined output contracts, warm typography, clean
            engineering, and firm privacy boundaries.
          </p>
        </div>
      </section>

      <section className="section band-ivory">
        <div className="container-narrow" style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
          <div>
            <h2 className="section-title" style={{ marginBottom: 10 }}>Our Guiding Principles</h2>
            <p className="lead">
              Every decision in the repository follows four straightforward standards:
            </p>
          </div>

          <div className="ruled-grid-2">
            <div className="ruled-cell">
              <span className="ruled-cell-index">01</span>
              <h3>AI-Only, Never Hardcoded</h3>
              <p>No static answer-key databases pretending to be intelligence. Ambiguous prompts are flagged honestly.</p>
            </div>
            <div className="ruled-cell">
              <span className="ruled-cell-index">02</span>
              <h3>Zero Fabricated Claims</h3>
              <p>No invented testimonials, fake user counts, or sample responses disguised as live AI output.</p>
            </div>
            <div className="ruled-cell">
              <span className="ruled-cell-index">03</span>
              <h3>Respect Reader Attention</h3>
              <p>MCQ mode gives the answer. Code mode gives clean code. Explanation mode teaches the steps. Each mode stays in its lane.</p>
            </div>
            <div className="ruled-cell">
              <span className="ruled-cell-index">04</span>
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
