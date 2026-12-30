import { useState } from 'react';

type PageId = 'home' | 'features' | 'how' | 'privacy' | 'usage';

const PAGES: Array<{ id: PageId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'features', label: 'Features' },
  { id: 'how', label: 'How it works' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'usage', label: 'Setup & Usage' },
];

export function App() {
  const [page, setPage] = useState<PageId>('home');

  return (
    <div>
      <header className="site-nav">
        <div className="site-nav-inner">
          <div className="brand">
            <span className="brand-dot" />
            <span>STUDY GUIDE</span>
          </div>
          <nav className="nav-links" aria-label="Primary navigation">
            {PAGES.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`nav-btn${page === p.id ? ' active' : ''}`}
                onClick={() => setPage(p.id)}
              >
                {p.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="container">
        {page === 'home' && (
          <>
            <section className="hero">
              <span className="eyebrow">Chrome Extension · AI-Only · No History</span>
              <h1>Your Intelligent AI Study Companion</h1>
              <p>
                STUDY GUIDE is a privacy-first Chrome Manifest V3 extension built for NEET
                students, college learners, and programmers. Select text, paste a question, or
                upload a diagram and get instant AI answers through a secure multi-provider backend.
              </p>
              <div className="cta-row">
                <button type="button" className="btn-primary" onClick={() => setPage('usage')}>
                  Load Extension Guide
                </button>
                <button type="button" className="btn-secondary" onClick={() => setPage('privacy')}>
                  Read Privacy Design
                </button>
              </div>
            </section>

            <h2 className="section-title">Four Focused Response Modes</h2>
            <div className="grid-4">
              <div className="card">
                <span className="mode-badge">DEFAULT</span>
                <h3>MCQ Only</h3>
                <p>
                  Returns only the correct option and answer text (e.g., B. Mitochondria), flags
                  ambiguous questions, and never fabricates answers.
                </p>
              </div>
              <div className="card">
                <span className="mode-badge">PROGRAMMING</span>
                <h3>Code</h3>
                <p>
                  Generate, explain, debug, and optimize Python, C, C++, Java, JS, TS, HTML, CSS,
                  SQL, and more with syntax-highlighted copyable blocks.
                </p>
              </div>
              <div className="card">
                <span className="mode-badge">LEARNING</span>
                <h3>Explanation</h3>
                <p>
                  Step-by-step solutions, formulas, scientific reasoning, worked examples, and
                  simplified beginner-friendly takeaways.
                </p>
              </div>
              <div className="card">
                <span className="mode-badge">AUTO</span>
                <h3>Smart</h3>
                <p>
                  Detects whether your input is an MCQ, code snippet, math problem, science
                  question, or concept and formats the answer accordingly.
                </p>
              </div>
            </div>
          </>
        )}

        {page === 'features' && (
          <>
            <h1 className="section-title">Features</h1>
            <div className="grid-2">
              <div className="card">
                <h3>Floating Assistant & Popup</h3>
                <p>
                  Use the compact toolbar popup or open the draggable, resizable Shadow-DOM
                  floating assistant on any web page without disturbing page styles.
                </p>
              </div>
              <div className="card">
                <h3>Multi-Provider AI Backend</h3>
                <p>
                  Switch between Google Gemini, Anthropic Claude, and OpenAI through a unified
                  server-side Node.js API. API keys stay off the frontend bundle.
                </p>
              </div>
              <div className="card">
                <h3>Image & Diagram Support</h3>
                <p>
                  Upload PNG, JPEG, WebP, or GIF images of biology diagrams, circuits, equations,
                  or code screenshots. Images are held only in memory and never saved.
                </p>
              </div>
              <div className="card">
                <h3>Emergency Close Shortcut</h3>
                <p>
                  Press <code>Alt+Shift+E</code> globally (or bare backtick <code>`</code> outside
                  text inputs) to close the assistant, cancel pending requests, clear temporary data,
                  and pause the session.
                </p>
              </div>
            </div>
          </>
        )}

        {page === 'how' && (
          <>
            <h1 className="section-title">How It Works</h1>
            <div className="card" style={{ marginBottom: 18 }}>
              <div className="code-box">
{`Chrome Extension (Popup / Floating Assistant)
       |
       v  HTTPS POST /api/solve (no-store)
Study Guide Backend API (Node.js + Express + Zod)
       |
       v  Mode Router (MCQ | Code | Explanation | Smart)
AI Provider Adapter (Gemini | Anthropic | OpenAI)
       |
       v  Structured Response (in-memory only, not logged)
Chrome Extension`}
              </div>
            </div>
            <p className="card" style={{ color: 'var(--muted)' }}>
              Google Docs note: Google Docs renders text on a canvas rather than standard HTML
              elements. When direct selection extraction is unavailable, Study Guide detects the
              canvas editor and guides you to copy (Ctrl+C) and paste into the assistant cleanly.
            </p>
          </>
        )}

        {page === 'privacy' && (
          <>
            <h1 className="section-title">Privacy & No-History Architecture</h1>
            <div className="card">
              <ul className="list">
                <li>
                  <strong>No question or answer history:</strong> Study Guide does not create chat
                  logs, search history, or saved question records in the browser or on the backend.
                </li>
                <li>
                  <strong>Temporary image processing:</strong> Attached images are read into memory
                  for the active request and discarded on clear or close.
                </li>
                <li>
                  <strong>Zero-content backend logging:</strong> Request logs record only anonymous
                  metadata such as mode, provider, token counts, latency, and a hashed client ID.
                </li>
                <li>
                  <strong>Optional BYOK trade-off:</strong> Personal API keys are forwarded only via
                  the <code>X-Provider-Api-Key</code> header when you configure BYOK in Settings.
                </li>
                <li>
                  <strong>Provider policies apply:</strong> Requests sent to Google Gemini,
                  Anthropic, or OpenAI are governed by the respective provider&apos;s data retention
                  and API terms.
                </li>
              </ul>
            </div>
          </>
        )}

        {page === 'usage' && (
          <>
            <h1 className="section-title">Setup & Usage</h1>
            <div className="card" style={{ marginBottom: 16 }}>
              <h3>1. Configure & start the backend</h3>
              <div className="code-box" style={{ marginTop: 10 }}>
{`cp .env.example .env
# Add GEMINI_API_KEY, ANTHROPIC_API_KEY, or OPENAI_API_KEY
npm install
npm run build:backend
npm run start --workspace=backend`}
              </div>
            </div>
            <div className="card">
              <h3>2. Load the extension in Chrome</h3>
              <div className="code-box" style={{ marginTop: 10 }}>
{`npm run build:extension
# Open chrome://extensions
# Enable "Developer mode"
# Click "Load unpacked" -> select STUDY-GUIDE/extension/dist`}
              </div>
            </div>
          </>
        )}
      </main>

      <footer className="site-footer">
        STUDY GUIDE — AI-only study companion. No answer-key databases. No question history.
      </footer>
    </div>
  );
}
