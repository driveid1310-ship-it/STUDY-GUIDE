import { Link } from '../lib/router';
import { BrandMark } from './BrandMark';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Link to="/" className="brand-link">
              <BrandMark size={24} />
              <span>OCRYX</span>
            </Link>
            <p style={{ fontSize: 13.5, maxWidth: 280, color: 'var(--text-secondary)' }}>
              Academic AI intelligence for MCQs, step-by-step concepts, and clean code. Zero
              stored question history.
            </p>
          </div>

          <div className="footer-col">
            <h4>Navigation</h4>
            <ul>
              <li><Link to="/">Home</Link></li>
              <li><Link to="/product">Product</Link></li>
              <li><Link to="/features">Features</Link></li>
              <li><Link to="/app">Open App</Link></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4>Architecture</h4>
            <ul>
              <li><Link to="/technology">Technology</Link></li>
              <li><Link to="/privacy">Privacy</Link></li>
              <li><Link to="/settings">API Settings</Link></li>
              <li><Link to="/about">About</Link></li>
              <li><Link to="/contact">Contact</Link></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4>Repository</h4>
            <ul>
              <li>
                <a
                  href="https://github.com/driveid1310-ship-it/STUDY-GUIDE"
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub<span className="footer-cursor" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/driveid1310-ship-it/STUDY-GUIDE/issues"
                  target="_blank"
                  rel="noreferrer"
                >
                  Issues ↗
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/driveid1310-ship-it/STUDY-GUIDE/blob/main/SETUP.md"
                  target="_blank"
                  rel="noreferrer"
                >
                  Setup Guide ↗
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© OCRYX — AI-only academic platform. No answer-key database.</span>
          <span>Toggle extension: Ctrl+Shift+A · Provider retention terms apply.</span>
        </div>
      </div>
    </footer>
  );
}
