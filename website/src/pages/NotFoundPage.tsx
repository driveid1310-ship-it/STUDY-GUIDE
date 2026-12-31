import { Link, usePageMeta } from '../lib/router';

export function NotFoundPage() {
  usePageMeta('404 — STUDY GUIDE', 'The requested route does not exist.');

  return (
    <section className="closing-finale" style={{ borderTop: 'none' }}>
      <div className="container">
        <span className="micro-label micro-label-red">Error 404</span>
        <h2>Route Not Found</h2>
        <p className="lead" style={{ maxWidth: 460, margin: '0 auto 32px' }}>
          The requested path does not exist. Return to the main interface or launch the live AI
          workspace directly.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, justifyContent: 'center' }}>
          <Link to="/" className="btn btn-primary">Return Home</Link>
          <Link to="/app" className="btn btn-secondary">Open /app</Link>
        </div>
      </div>
    </section>
  );
}
