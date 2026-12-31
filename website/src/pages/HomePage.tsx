import { CodeBlock } from '../components/CodeBlock';
import { InteractiveDemo } from '../components/InteractiveDemo';
import { WorkspaceIllustration } from '../components/WorkspaceIllustration';
import { MODES, SUBJECT_GROUPS } from '../lib/constants';
import { Link, usePageMeta } from '../lib/router';

const ROMAN = ['I', 'II', 'III', 'IV'];

export function HomePage() {
  usePageMeta(
    'Study Guide — Intelligent Academic Workspace for MCQs, Code & Concepts',
    'A privacy-first academic workspace and Chrome MV3 extension for solving MCQs, learning step-by-step concepts, and writing clean code with zero question history.'
  );

  return (
    <>
      {/* 1. Editorial Masthead Hero (Parchment) */}
      <section className="hero">
        <div className="container">
          <div className="hero-masthead-rule">
            <span>Academic Workspace &amp; Chrome MV3 Extension</span>
            <span>No History · Multi-Provider AI</span>
          </div>

          <div className="hero-grid">
            <div className="hero-copy">
              <h1 className="display-title">
                Quiet clarity for serious study, reasoning, and code.
              </h1>
              <p className="lead">
                Study Guide is an editorial-grade academic companion built for students, researchers,
                and programmers. Move effortlessly between direct MCQ answers, step-by-step
                explanations, clean code, and smart classification — without saving your question
                history.
              </p>
              <div className="hero-actions">
                <Link to="/app" className="btn btn-primary">
                  Open AI Workspace
                </Link>
                <Link to="/product" className="btn btn-secondary">
                  Explore the Product
                </Link>
              </div>

              <div className="hero-colophon">
                <div className="hero-colophon-item">
                  <span className="hero-colophon-num">4 Modes</span>
                  <span className="hero-colophon-label">Strict output contracts</span>
                </div>
                <div className="hero-colophon-item">
                  <span className="hero-colophon-num">Ctrl+Shift+A</span>
                  <span className="hero-colophon-label">Single extension toggle</span>
                </div>
                <div className="hero-colophon-item">
                  <span className="hero-colophon-num">Zero History</span>
                  <span className="hero-colophon-label">No stored prompts or images</span>
                </div>
              </div>
            </div>

            <WorkspaceIllustration />
          </div>
        </div>
      </section>

      {/* 2. Interactive Folio Preview (Ivory) */}
      <section className="section band-ivory">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Interactive Preview</span>
            <h2 className="section-title">Inspect how each mode shapes the response.</h2>
            <p className="lead">
              Select a mode and specimen prompt below. Every answer in this reader is a clearly
              labelled static demonstration — visit <code>/app</code> to query your live backend.
            </p>
          </div>
          <InteractiveDemo />
        </div>
      </section>

      {/* 3. Four AI Modes — Editorial Ruled Ledger (Blush Beige) */}
      <section className="section band-blush">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Four Focused Modes</span>
            <h2 className="section-title">One desk, four disciplined response formats.</h2>
            <p className="lead">
              Each mode applies its own server-side system prompt so responses stay accurate to the
              task instead of drowning you in filler.
            </p>
          </div>

          <div className="editorial-ledger">
            {MODES.map((m, idx) => (
              <div key={m.id} className="ledger-row">
                <span className="ledger-index">{ROMAN[idx] ?? idx + 1}. {m.shortLabel.toUpperCase()}</span>
                <h3 className="ledger-title">{m.label}</h3>
                <div className="ledger-body">
                  <p>{m.description}</p>
                  <span className="ledger-meta">Output format: {m.outputStyle}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Focused Editorial Demonstrations (Parchment) */}
      <section className="section band-parchment">
        <div className="container">
          <div className="split-row">
            <div className="split-copy">
              <span className="kicker">Specimen I · MCQ Only</span>
              <h3>Option and answer text. Nothing extraneous.</h3>
              <p>
                Built for rapid revision across biology, chemistry, physics, and computer science
                question banks. MCQ Only returns strictly the option letter and answer text, and
                flags ambiguous items rather than fabricating certainty.
              </p>
              <span className="badge badge-warn" style={{ alignSelf: 'flex-start' }}>Static Sample Output</span>
            </div>
            <div className="demo-frame" style={{ padding: 24 }}>
              <div className="demo-prompt-box" style={{ marginBottom: 16 }}>
                {`In a plant cell, which organelle maintains turgor pressure and stores cell sap?\nA) Ribosome   B) Large central vacuole   C) Centrosome   D) Nucleolus`}
              </div>
              <div className="md-output">
                <div className="md-mcq-answer">B. Large central vacuole</div>
              </div>
            </div>
          </div>

          <div className="split-row">
            <div className="demo-frame" style={{ padding: 24 }}>
              <CodeBlock
                language="python"
                code={`def is_palindrome(text: str) -> bool:
    chars = [c.lower() for c in text if c.isalnum()]
    return chars == chars[::-1]`}
              />
              <p style={{ fontSize: 13.5, marginTop: 8 }}>
                Time complexity: <code>O(n)</code> · Space complexity: <code>O(n)</code>
              </p>
            </div>
            <div className="split-copy">
              <span className="kicker">Specimen II · Code</span>
              <h3>Clean, copyable code printed on deep wine.</h3>
              <p>
                Generate, explain, debug, and optimize Python, C, C++, Java, JavaScript,
                TypeScript, SQL, HTML, and CSS. Code blocks render safely as pure JSX with zero
                <code>dangerouslySetInnerHTML</code>.
              </p>
              <span className="badge badge-warn" style={{ alignSelf: 'flex-start' }}>Static Sample Output</span>
            </div>
          </div>

          <div className="split-row">
            <div className="split-copy">
              <span className="kicker">Specimen III · Explanation</span>
              <h3>Step-by-step derivations you can follow.</h3>
              <p>
                When you want understanding rather than a quick check, Explanation mode separates
                given values, governing formulas, numbered working steps, and the final result.
              </p>
              <span className="badge badge-warn" style={{ alignSelf: 'flex-start' }}>Static Sample Output</span>
            </div>
            <div className="demo-frame" style={{ padding: 26 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 15, color: 'var(--espresso-body)' }}>
                <div><strong style={{ color: 'var(--oxblood)' }}>Formula:</strong> <code>F = m × a</code></div>
                <div><strong style={{ color: 'var(--oxblood)' }}>1. Given:</strong> Mass <code>m = 5 kg</code>, acceleration <code>a = 3 m/s²</code></div>
                <div><strong style={{ color: 'var(--oxblood)' }}>2. Substitute:</strong> <code>F = 5 × 3</code></div>
                <div style={{ color: 'var(--sage-deep)', fontWeight: 600 }}>Result: Net force is 15 N in the direction of acceleration.</div>
              </div>
            </div>
          </div>

          <div className="split-row">
            <div className="demo-frame" style={{ padding: 26, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <span className="badge badge-burgundy">Smart Classifier</span>
                <span className="badge">Detected: calculation</span>
              </div>
              <div className="demo-prompt-box">
                Input: &ldquo;Find the derivative of f(x) = 3x⁴ − 5x² + 7&rdquo;
              </div>
              <div style={{ fontSize: 15, color: 'var(--espresso)' }}>
                Power rule applied term-by-term:{' '}
                <strong style={{ color: 'var(--oxblood)', fontFamily: 'var(--font-display)' }}>
                  f&apos;(x) = 12x³ − 10x
                </strong>
              </div>
            </div>
            <div className="split-copy">
              <span className="kicker">Specimen IV · Smart Mode</span>
              <h3>Automatic classification for mixed problem sets.</h3>
              <p>
                Smart mode inspects text or uploaded diagrams, infers whether the task is an MCQ,
                programming question, calculation, or conceptual query, and formats the response
                accordingly.
              </p>
              <span className="badge badge-warn" style={{ alignSelf: 'flex-start' }}>Static Sample Output</span>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Signature Deep Wine Band — Subjects & Architecture */}
      <section className="section band-wine">
        <div className="container">
          <div className="section-header">
            <span className="kicker kicker-light">Disciplines &amp; Architecture</span>
            <h2 className="section-title">Designed across the sciences and software engineering.</h2>
            <p style={{ color: '#e6d7cb', fontSize: '1.08rem' }}>
              No static answer-key database — every request moves securely through the Study Guide
              API to your configured AI provider, with zero content persisted along the way.
            </p>
          </div>

          <div className="wine-columns">
            {SUBJECT_GROUPS.map((group) => (
              <div key={group.category} className="wine-col">
                <h4>{group.category}</h4>
                <ul>
                  {group.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="arch-pipeline">
            <div className="arch-stage">
              <span className="arch-stage-num">STEP 01</span>
              <h3>Client Input</h3>
              <p>Text or PNG/JPEG/WebP/GIF diagram up to 4 MB from the web desk or Chrome extension.</p>
            </div>
            <div className="arch-stage">
              <span className="arch-stage-num">STEP 02</span>
              <h3>Validation &amp; Limits</h3>
              <p>Zod schemas, Helmet, strict CORS, and hashed in-memory rate limits guard every route.</p>
            </div>
            <div className="arch-stage">
              <span className="arch-stage-num">STEP 03</span>
              <h3>Mode Router</h3>
              <p>Applies the dedicated system prompt for MCQ, Code, Explanation, or Smart mode.</p>
            </div>
            <div className="arch-stage">
              <span className="arch-stage-num">STEP 04</span>
              <h3>Provider Adapter</h3>
              <p>Routes to Gemini, Anthropic, or OpenAI and replies with <code>no-store</code> headers.</p>
            </div>
          </div>

          <div style={{ marginTop: 36, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <Link to="/technology" className="btn btn-on-wine">
              Read Technical Architecture
            </Link>
            <Link to="/privacy" className="btn btn-outline-wine">
              Review Privacy Notes
            </Link>
          </div>
        </div>
      </section>

      {/* 6. Privacy Principles (Ivory) */}
      <section className="section band-ivory">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Privacy Principles</span>
            <h2 className="section-title">Engineered not to keep a record of what you ask.</h2>
            <p className="lead">
              Study questions and uploaded diagrams remain in active memory solely for the current
              request.
            </p>
          </div>

          <div className="ruled-grid-2">
            <div className="ruled-cell">
              <span className="ruled-cell-index">P01 · BROWSER</span>
              <h3>No Persistent History</h3>
              <p>No question logs, answer feeds, or saved image galleries in browser storage or on the backend.</p>
            </div>
            <div className="ruled-cell">
              <span className="ruled-cell-index">P02 · ALLOWLIST</span>
              <h3>Strict 6-Key Extension Storage</h3>
              <p>The Chrome extension persists only mode, backendUrl, provider, byokKey, enabled, and clientId.</p>
            </div>
            <div className="ruled-cell">
              <span className="ruled-cell-index">P03 · LOGGING</span>
              <h3>Redacted Metadata Only</h3>
              <p>Server logs strip prompts, images, and API keys; API responses return private <code>no-store</code> headers.</p>
            </div>
            <div className="ruled-cell">
              <span className="ruled-cell-index">P04 · DISCLOSURE</span>
              <h3>Provider Policies Apply</h3>
              <p>Queries sent to Google Gemini, Anthropic, or OpenAI are governed by each provider&apos;s own API retention terms.</p>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Final Editorial Call to Action (Blush Beige) */}
      <section className="section band-blush">
        <div className="container" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 32 }}>
          <div style={{ maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <span className="kicker">Begin a Session</span>
            <h2 className="section-title">Open the workspace or load the extension locally.</h2>
            <p className="lead">
              Use the browser desk directly at <code>/app</code>, or follow the setup guide to
              install the Manifest V3 Chrome extension.
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <Link to="/app" className="btn btn-primary">
              Launch /app Workspace
            </Link>
            <Link to="/privacy" className="btn btn-secondary">
              Read Privacy Design
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
