import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../lib/auth';
import { Link } from '../lib/router';

export function AccountSwitcher() {
  const { user, savedAccounts, startGoogleSignIn, switchAccount, removeAccount, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  if (!user && savedAccounts.length === 0) return null;

  return (
    <div ref={wrapRef} style={{ position: 'relative', height: '100%', display: 'flex', alignItems: 'center' }}>
      <button
        type="button"
        className="nav-link"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((p) => !p)}
        style={{
          background: 'transparent',
          border: 'none',
          borderLeft: '1px solid var(--border-primary)',
          paddingInline: 16,
          color: 'var(--text-primary)',
        }}
      >
        {user ? user.name.split(' ')[0] : 'Accounts'} ▾
      </button>

      {open && (
        <div
          role="menu"
          style={{
            position: 'absolute',
            top: '100%',
            right: 0,
            minWidth: 280,
            background: 'var(--bg-charcoal)',
            border: '1px solid var(--border-secondary)',
            zIndex: 150,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-primary)', fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.12em', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Saved Accounts ({savedAccounts.length})
          </div>

          {savedAccounts.map((acct) => (
            <div
              key={acct.id}
              style={{
                padding: '10px 14px',
                borderBottom: '1px solid var(--border-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                background: acct.active ? 'var(--wine-dark)' : 'transparent',
              }}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  if (!acct.active) void switchAccount(acct.id);
                  setOpen(false);
                }}
                style={{
                  flex: 1,
                  textAlign: 'left',
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {acct.name} {acct.active ? '· Active' : ''}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{acct.email}</div>
              </button>
              <button
                type="button"
                aria-label={`Remove ${acct.email} from this device`}
                onClick={() => void removeAccount(acct.id)}
                style={{
                  background: 'transparent',
                  border: '1px solid var(--border-primary)',
                  color: 'var(--text-secondary)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10,
                  padding: '3px 6px',
                }}
              >
                ×
              </button>
            </div>
          ))}

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                startGoogleSignIn();
              }}
              style={{
                textAlign: 'left',
                padding: '11px 14px',
                background: 'transparent',
                border: 'none',
                borderBottom: '1px solid var(--border-primary)',
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: 'var(--text-primary)',
              }}
            >
              + Add Google Account
            </button>
            <Link
              to="/settings"
              onClick={() => setOpen(false)}
              style={{
                padding: '11px 14px',
                borderBottom: '1px solid var(--border-primary)',
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: 'var(--text-secondary)',
              }}
            >
              API Settings
            </Link>
            {user && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  void logout();
                }}
                style={{
                  textAlign: 'left',
                  padding: '11px 14px',
                  background: 'transparent',
                  border: 'none',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  color: 'var(--red-bright)',
                }}
              >
                Sign Out Active
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
