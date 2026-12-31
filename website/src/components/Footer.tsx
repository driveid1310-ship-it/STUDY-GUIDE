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
              <span>STUDY GUIDE</span>
            </Link>
            <p style={{ fontSize: 13.5, maxWidth: 300 }}>
              An intelligent academic workspace for solving MCQs, learning concepts, and writing
              clean code — with zero question history.
            </p>
            <span className="badge badge-accent" style={{ alignSelf: 'flex-start' }}>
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
            <h4>Trust</h4>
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
          <span>STUDY GUIDE — Built for focused academic work. No answer-key databases.</span>
          <span>Toggle extension with Ctrl+Shift+A · Requests governed by provider terms.</span>
        </div>
      </div>
    </footer>
  );
}
