import { Link } from '../lib/router';
import { BrandMark } from './BrandMark';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Link to="/" className="brand-link brand-link-light">
              <BrandMark size={28} variant="light" />
              <span>Study Guide</span>
            </Link>
            <p style={{ fontSize: 14, maxWidth: 310, color: '#e6d7cb', lineHeight: 1.65 }}>
              An intelligent academic workspace for solving multiple-choice questions, studying
              concepts, and writing clean code — built with zero question history.
            </p>
            <span
              style={{
                alignSelf: 'flex-start',
                fontFamily: 'var(--font-mono)',
                fontSize: 10.5,
                letterSpacing: '0.09em',
                textTransform: 'uppercase',
                color: '#e8c7b8',
                border: '1px solid rgba(217, 197, 165, 0.35)',
                padding: '4px 10px',
                borderRadius: 'var(--radius-sm)',
              }}
            >
              No History · AI-Only
            </span>
          </div>

          <div className="footer-col">
            <h4>Product</h4>
            <ul>
              <li><Link to="/product">Overview</Link></li>
              <li><Link to="/features">Features &amp; Modes</Link></li>
              <li><Link to="/app">Web Workspace</Link></li>
              <li><Link to="/technology">Architecture</Link></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4>Editorial &amp; Trust</h4>
            <ul>
              <li><Link to="/privacy">Privacy Design</Link></li>
              <li><Link to="/about">Vision &amp; Principles</Link></li>
              <li><Link to="/contact">Contact &amp; Feedback</Link></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4>Source</h4>
            <ul>
              <li>
                <a
                  href="https://github.com/driveid1310-ship-it/STUDY-GUIDE"
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub Repository
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/driveid1310-ship-it/STUDY-GUIDE/issues"
                  target="_blank"
                  rel="noreferrer"
                >
                  Report an Issue
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/driveid1310-ship-it/STUDY-GUIDE/blob/main/SETUP.md"
                  target="_blank"
                  rel="noreferrer"
                >
                  Setup Guide
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <span>Study Guide — Built for focused academic work. No answer-key databases.</span>
          <span>Extension toggle: Ctrl+Shift+A · Provider retention terms apply.</span>
        </div>
      </div>
    </footer>
  );
}
