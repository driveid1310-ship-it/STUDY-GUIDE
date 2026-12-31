import { Link, usePageMeta } from '../lib/router';

export function NotFoundPage() {
  usePageMeta('Page Not Found — Study Guide', 'The requested route does not exist.');

  return (
    <section className="section band-parchment" style={{ borderTop: 'none', paddingBlock: 112 }}>
      <div className="container-narrow" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
        <span className="badge badge-burgundy">404 · Not Found</span>
        <h1 className="display-title" style={{ fontSize: 'clamp(2.2rem, 4vw, 3.25rem)' }}>
          This page could not be found.
        </h1>
        <p className="lead" style={{ maxWidth: 460 }}>
          The link may be outdated or mistyped. Return to the main edition or open the academic
          workspace directly.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 8 }}>
          <Link to="/" className="btn btn-primary">Return Home</Link>
          <Link to="/app" className="btn btn-secondary">Open /app Workspace</Link>
        </div>
      </div>
    </section>
  );
}
