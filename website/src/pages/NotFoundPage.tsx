import { Link, usePageMeta } from '../lib/router';

export function NotFoundPage() {
  usePageMeta('Page Not Found — STUDY GUIDE', 'The requested route does not exist.');

  return (
    <section className="section" style={{ borderTop: 'none', paddingBlock: 110 }}>
      <div className="container-narrow" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
        <span className="badge badge-warn">404 · Not Found</span>
        <h1 className="display-title" style={{ fontSize: 'clamp(2rem, 4vw, 3rem)' }}>
          This page doesn&apos;t exist.
        </h1>
        <p className="lead" style={{ maxWidth: 460 }}>
          The link may be outdated or mistyped. Head back to the overview or launch the AI
          workspace directly.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 8 }}>
          <Link to="/" className="btn btn-primary">Go Home</Link>
          <Link to="/app" className="btn btn-secondary">Open /app Workspace</Link>
        </div>
      </div>
    </section>
  );
}
