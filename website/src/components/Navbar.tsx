import { useEffect, useState } from 'react';
import { Link, useRouter } from '../lib/router';
import { AccountSwitcher } from './AccountSwitcher';
import { BrandMark } from './BrandMark';

const NAV_ITEMS = [
  { to: '/product', label: 'Product' },
  { to: '/features', label: 'Features' },
  { to: '/technology', label: 'Technology' },
  { to: '/privacy', label: 'Privacy' },
  { to: '/settings', label: 'API Settings' },
  { to: '/contact', label: 'Contact' },
];

export function Navbar() {
  const { path } = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [path]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <header className="site-header">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <div className="nav-inner">
        <Link to="/" className="brand-link" aria-label="OCRYX Home">
          <BrandMark size={26} />
          <span>OCRYX</span>
        </Link>

        <nav className="nav-desktop" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <Link key={item.to} to={item.to} className="nav-link">
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="nav-actions">
          <AccountSwitcher />
          <Link to="/app" className="nav-cta-flush">
            Open App
          </Link>
          <button
            type="button"
            className="nav-toggle"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-panel"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      <div
        id="mobile-nav-panel"
        className={`nav-mobile-panel${menuOpen ? ' open' : ''}`}
        aria-label="Mobile navigation"
      >
        <Link to="/" className="nav-mobile-link">
          Home
        </Link>
        {NAV_ITEMS.map((item) => (
          <Link key={item.to} to={item.to} className="nav-mobile-link">
            {item.label}
          </Link>
        ))}
        <Link to="/app" className="btn btn-primary" style={{ marginTop: 28 }}>
          Open AI Workspace
        </Link>
      </div>
    </header>
  );
}
