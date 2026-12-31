import { CodeBlock } from '../components/CodeBlock';
import { InteractiveDemo } from '../components/InteractiveDemo';
import { WorkspaceIllustration } from '../components/WorkspaceIllustration';
import { MODES, SUBJECT_GROUPS } from '../lib/constants';
import { Link, usePageMeta } from '../lib/router';

export function HomePage() {
  usePageMeta(
    'STUDY GUIDE — Intelligent Academic Workspace for MCQs, Code & Concepts',
    'A privacy-first AI academic workspace and Chrome MV3 extension for solving MCQs, understanding step-by-step concepts, and writing clean code with zero question history.'
  );

  return (
    <>
      {/* 1. Hero */}
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="kicker">
              <span className="kicker-dot" />
              Web Workspace + Chrome MV3 Extension
            </span>
            <h1 className="display-title">
              Precision answers for MCQs, concepts, and code.
            </h1>
            <p className="lead">
              STUDY GUIDE is an intelligent academic workspace built for focused students and
              programmers. Switch cleanly between direct MCQ output, syntax-highlighted code,
              step-by-step explanations, and auto-classification — without storing your question
              history.
            </p>
            <div className="hero-actions">
              <Link to="/app" className="btn btn-primary">
                Launch AI Workspace
              </Link>
              <Link to="/product" className="btn btn-secondary">
                Explore the Product
              </Link>
            </div>
            <div className="hero-meta">
              <span><strong>4</strong> focused modes</span>
              <span><strong>Ctrl+Shift+A</strong> single extension toggle</span>
              <span><strong>0</strong> stored question history</span>
            </div>
          </div>

          <WorkspaceIllustration />
        </div>
      </section>

      {/* 2. Interactive Product Preview */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Interactive Preview</span>
            <h2 className="section-title">Inspect how each mode shapes the answer.</h2>
            <p className="lead">
              Select a mode and sample question below. Every response in this preview is a clearly
              labelled static demonstration — open <code>/app</code> to query your live backend.
            </p>
          </div>
          <InteractiveDemo />
        </div>
      </section>

      {/* 3. Four AI Modes */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Four AI Modes</span>
            <h2 className="section-title">One interface, four distinct response contracts.</h2>
            <p className="lead">
              Each mode sends a dedicated system prompt to the server-side router so output stays
              disciplined instead of rambling.
            </p>
          </div>

          <div className="matrix-grid">
            {MODES.map((m, idx) => (
              <div key={m.id} className="matrix-cell">
                <span className="matrix-cell-index">0{idx + 1} / {m.shortLabel.toUpperCase()}</span>
                <h3>{m.label}</h3>
                <p>{m.description}</p>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-faint)', marginTop: 'auto', paddingTop: 10 }}>
                  Output: {m.outputStyle}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Focused Mode Demonstrations */}
      <section className="section">
        <div className="container">
          {/* MCQ Demonstration */}
          <div className="split-row">
            <div className="split-copy">
              <span className="kicker">MCQ Only Demonstration</span>
              <h3>Option and answer text. Nothing else.</h3>
              <p>
                When revising hundreds of NEET or university MCQs, paragraphs of filler slow you
                down. MCQ Only returns the exact option letter and answer text, and flags ambiguous
                prompts rather than guessing.
              </p>
              <span className="badge badge-warn" style={{ alignSelf: 'flex-start' }}>Static Sample Output</span>
            </div>
            <div className="demo-frame" style={{ padding: 20 }}>
              <div className="demo-prompt-box" style={{ marginBottom: 14 }}>
                {`In a plant cell, which organelle maintains turgor pressure and stores cell sap?\nA) Ribosome  B) Large central vacuole  C) Centrosome  D) Nucleolus`}
              </div>
              <div className="md-output">
                <div className="md-mcq-answer">B. Large central vacuole</div>
              </div>
            </div>
          </div>

          {/* Code Demonstration */}
          <div className="split-row">
            <div className="demo-frame" style={{ padding: 20 }}>
              <CodeBlock
                language="python"
                code={`def is_palindrome(text: str) -> bool:
    cleaned = [ch.lower() for ch in text if ch.isalnum()]
    return cleaned == cleaned[::-1]`}
              />
              <p style={{ fontSize: 13 }}>
                Time complexity: <code>O(n)</code> · Space complexity: <code>O(n)</code>
              </p>
            </div>
            <div className="split-copy">
              <span className="kicker">Code Demonstration</span>
              <h3>Clean, copyable code with complexity notes.</h3>
              <p>
                Generate, explain, debug, and optimize Python, C, C++, Java, JavaScript,
                TypeScript, SQL, HTML, and CSS. Output is rendered in safe, syntax-highlighted
                blocks with one-click copy.
              </p>
              <span className="badge badge-warn" style={{ alignSelf: 'flex-start' }}>Static Sample Output</span>
            </div>
          </div>

          {/* Explanation Demonstration */}
          <div className="split-row">
            <div className="split-copy">
              <span className="kicker">Explanation Demonstration</span>
              <h3>Structured reasoning, formulas, and worked steps.</h3>
              <p>
                Switch to Explanation when you need to learn the underlying principle. Responses
                separate given quantities, relevant formulas, numbered derivation steps, and the
                final takeaway.
              </p>
              <span className="badge badge-warn" style={{ alignSelf: 'flex-start' }}>Static Sample Output</span>
            </div>
            <div className="demo-frame" style={{ padding: 22 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14, color: 'var(--text-secondary)' }}>
                <div><strong style={{ color: 'var(--text)' }}>Formula:</strong> <code>F = m × a</code></div>
                <div><strong style={{ color: 'var(--text)' }}>1. Given:</strong> Mass <code>m = 5 kg</code>, acceleration <code>a = 3 m/s²</code></div>
                <div><strong style={{ color: 'var(--text)' }}>2. Substitute:</strong> <code>F = 5 × 3</code></div>
                <div><strong style={{ color: 'var(--accent)' }}>Result:</strong> Net force is <strong>15 N</strong> in the direction of acceleration.</div>
              </div>
            </div>
          </div>

          {/* Smart Demonstration */}
          <div className="split-row">
            <div className="demo-frame" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <span className="badge badge-accent">Smart Classifier</span>
                <span className="badge">Detected: calculation</span>
              </div>
              <div className="demo-prompt-box">
                Input: &ldquo;Find the derivative of f(x) = 3x⁴ − 5x² + 7&rdquo;
              </div>
              <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                Power rule applied term-by-term: <strong style={{ color: 'var(--accent)' }}>f&apos;(x) = 12x³ − 10x</strong>
              </div>
            </div>
            <div className="split-copy">
              <span className="kicker">Smart Mode Demonstration</span>
              <h3>Skip manual switching when studying mixed sheets.</h3>
              <p>
                Smart mode inspects each prompt — text or diagram image — classifies whether it is
                an MCQ, code task, calculation, or concept, and returns the response format that
                fits best.
              </p>
              <span className="badge badge-warn" style={{ alignSelf: 'flex-start' }}>Static Sample Output</span>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Supported Subjects */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Supported Subjects</span>
            <h2 className="section-title">Built across exam prep, theory, and engineering.</h2>
            <p className="lead">
              No hardcoded answer-key database — questions are processed by your configured AI
              provider, covering text and diagram-based problems across disciplines.
            </p>
          </div>
          <div className="subject-strip">
            {SUBJECT_GROUPS.map((group) => (
              <div key={group.category} className="subject-group">
                <h4>{group.category}</h4>
                <ul>
                  {group.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. How It Works & Architecture */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Architecture &amp; How It Works</span>
            <h2 className="section-title">Clean separation between client, API, and provider.</h2>
            <p className="lead">
              Both the Chrome extension and the <code>/app</code> web workspace talk to the same
              Express + Zod backend. Provider credentials never ship in browser bundles.
            </p>
          </div>
          <div className="arch-pipeline">
            <div className="arch-stage">
              <span className="arch-stage-num">STEP 01</span>
              <h3>Client Input</h3>
              <p>Type a question, paste text, or attach a PNG/JPEG/WebP/GIF diagram up to 4 MB.</p>
            </div>
            <div className="arch-stage">
              <span className="arch-stage-num">STEP 02</span>
              <h3>Validation &amp; Limits</h3>
              <p>Zod validates size and MIME types; CORS, Helmet, and rate limits protect the API.</p>
            </div>
            <div className="arch-stage">
              <span className="arch-stage-num">STEP 03</span>
              <h3>Mode Router</h3>
              <p>Attaches the strict system prompt for MCQ, Code, Explanation, or Smart mode.</p>
            </div>
            <div className="arch-stage">
              <span className="arch-stage-num">STEP 04</span>
              <h3>Provider Adapter</h3>
              <p>Dispatches to Gemini, Anthropic, or OpenAI and returns with <code>no-store</code> headers.</p>
            </div>
          </div>
          <div style={{ marginTop: 24 }}>
            <Link to="/technology" className="btn btn-secondary">
              Read Technical Architecture →
            </Link>
          </div>
        </div>
      </section>

      {/* 7. Privacy Principles */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <span className="kicker">Privacy Principles</span>
            <h2 className="section-title">Designed not to remember what you ask.</h2>
            <p className="lead">
              Study questions and diagrams stay in temporary memory only for the active request.
            </p>
          </div>
          <div className="matrix-grid">
            <div className="matrix-cell">
              <span className="matrix-cell-index">P01</span>
              <h3>No Persistent History</h3>
              <p>No question logs, answer history tables, or saved image galleries in the browser or backend.</p>
            </div>
            <div className="matrix-cell">
              <span className="matrix-cell-index">P02</span>
              <h3>Strict Storage Allowlist</h3>
              <p>The Chrome extension permits only 6 preference keys: mode, backendUrl, provider, byokKey, enabled, and clientId.</p>
            </div>
            <div className="matrix-cell">
              <span className="matrix-cell-index">P03</span>
              <h3>Redacted Logging &amp; no-store</h3>
              <p>Backend logs record only non-content metadata (latency, tokens, mode, hashed client ID) and return private no-store headers.</p>
            </div>
            <div className="matrix-cell">
              <span className="matrix-cell-index">P04</span>
              <h3>Honest Provider Disclosure</h3>
              <p>When queries are forwarded to Google Gemini, Anthropic, or OpenAI, those providers&apos; own API retention policies apply.</p>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Final CTA */}
      <section className="section">
        <div className="container" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 28 }}>
          <div style={{ maxWidth: 600, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="kicker">Ready to study</span>
            <h2 className="section-title">Open the workspace or load the extension.</h2>
            <p className="lead">
              Use the web workspace directly in your browser at <code>/app</code>, or follow the
              setup documentation to load the Manifest V3 extension locally.
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <Link to="/app" className="btn btn-primary">
              Launch /app Workspace
            </Link>
            <Link to="/privacy" className="btn btn-secondary">
              Review Privacy Policy
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
