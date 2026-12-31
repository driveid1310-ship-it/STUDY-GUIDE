import { Link, usePageMeta } from '../lib/router';

export function AboutPage() {
  usePageMeta(
    'About — STUDY GUIDE',
    'Product vision and principles behind STUDY GUIDE: focused AI-only assistance for serious students and developers.'
  );

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="micro-label micro-label-red">01 — About</span>
          <h1>Precision Over Noise. Intelligence Over Spectacle.</h1>
          <p>
            Most study platforms wrap a generic chat box inside cluttered feeds and persistent
            history logs. Study Guide takes the opposite approach: strict response contracts,
            deliberate typography, and hard privacy boundaries.
          </p>
        </div>
      </section>

      <section className="section band-charcoal">
        <div className="container">
          <div className="section-bar">
            <span className="micro-label">02 — Core Principles</span>
            <span className="micro-index">01 — 04</span>
          </div>

          <div className="ruled-grid-2">
            <div className="ruled-cell">
              <span className="micro-index">01</span>
              <h3>AI-Only, Never Hardcoded</h3>
              <p>No static answer-key databases pretending to be intelligence. Ambiguous prompts are flagged honestly.</p>
            </div>
            <div className="ruled-cell">
              <span className="micro-index">02</span>
              <h3>Zero Fabricated Claims</h3>
              <p>No invented testimonials, fake user counts, or sample responses disguised as live AI output.</p>
            </div>
            <div className="ruled-cell">
              <span className="micro-index">03</span>
              <h3>Respect Attention</h3>
              <p>MCQ returns the option. Code returns clean code. Explanation teaches the steps. Every mode stays focused.</p>
            </div>
            <div className="ruled-cell">
              <span className="micro-index">04</span>
              <h3>Privacy as Architecture</h3>
              <p>No history databases, tracking scripts, or mandatory accounts to collect student study data.</p>
            </div>
          </div>

          <div style={{ marginTop: 36, display: 'flex', flexWrap: 'wrap', gap: 14 }}>
            <Link to="/app" className="btn btn-primary">Open AI Workspace</Link>
            <Link to="/contact" className="btn btn-secondary">Contact &amp; Feedback</Link>
          </div>
        </div>
      </section>
    </>
  );
}
