import { useState } from 'react';
import { InteractiveDemo } from '../components/InteractiveDemo';
import { WorkspaceIllustration } from '../components/WorkspaceIllustration';
import { MODES, SUBJECT_GROUPS } from '../lib/constants';
import { Link, usePageMeta } from '../lib/router';

const MODE_DETAILS: Record<
  string,
  { includes: string[]; bestFor: string }
> = {
  mcq: {
    includes: [
      'Returns option letter and exact answer text only',
      'Suppresses unnecessary filler paragraphs',
      'Flags ambiguous questions instead of guessing',
    ],
    bestFor: 'Rapid NEET, JEE, and university MCQ revision where speed and clarity matter most.',
  },
  code: {
    includes: [
      'Generate, explain, debug, and optimize across 10+ languages',
      'Safe syntax-highlighted blocks with one-click copy',
      'Concise time and space complexity takeaways',
    ],
    bestFor: 'Debugging race conditions, writing algorithms, SQL queries, and reviewing assignments.',
  },
  explanation: {
    includes: [
      'Structured given values, governing formulas, and steps',
      'Worked examples with clear final conclusions',
      'Accessible academic language without fluff',
    ],
    bestFor: 'Building deep conceptual intuition for physics, chemistry, math, and CS theory.',
  },
  smart: {
    includes: [
      'Auto-classifies MCQ, code, math, or concept prompts',
      'Adapts formatting contract dynamically per input',
      'Works across both typed text and uploaded diagrams',
    ],
    bestFor: 'Mixed study sheets where switching modes manually slows down your flow.',
  },
};

export function HomePage() {
  usePageMeta(
    'STUDY GUIDE — Academic AI Intelligence',
    'A Blood Red × Obsidian Black academic AI intelligence workspace and Chrome MV3 extension for MCQs, step-by-step concepts, and clean code with zero question history.'
  );

  const [activeModeIdx, setActiveModeIdx] = useState(0);
  const activeMode = MODES[activeModeIdx] ?? MODES[0]!;
  const detail = MODE_DETAILS[activeMode.id] ?? MODE_DETAILS.mcq!;
  const progressPct = ((activeModeIdx + 1) / MODES.length) * 100;

  return (
    <>
      {/* 00 — Opening / Hero */}
      <section className="hero">
        <div className="hero-inner">
          <div className="hero-lockup">
            <span className="micro-label micro-label-red">
              Academic Platform · Web + Chrome MV3
            </span>
            <h1 className="display-hero">
              Study<span className="hero-star-sep" aria-hidden="true" />Guide
            </h1>
            <div className="display-sub">Academic AI Intelligence</div>
            <p className="hero-lede">
              Precision answers for multiple-choice questions, step-by-step derivations, and
              production-grade code. Engineered with four strict response contracts and zero
              stored question history.
            </p>
            <div className="hero-cta-row">
              <Link to="/app" className="btn btn-primary">
                Launch Workspace
              </Link>
              <Link to="/product" className="btn btn-secondary">
                Explore Platform
              </Link>
            </div>
          </div>

          <WorkspaceIllustration />
        </div>

        <div className="hero-bottom-rail">
          <div className="hero-rail-cell">
            <span className="hero-rail-key">01 / Response Engine</span>
            <span className="hero-rail-val">MCQ Only · Code · Explanation · Smart</span>
          </div>
          <div className="hero-rail-cell">
            <span className="hero-rail-key">02 / Extension Toggle</span>
            <span className="hero-rail-val">Single shortcut: Ctrl+Shift+A</span>
          </div>
          <div className="hero-rail-cell">
            <span className="hero-rail-key">03 / Privacy Boundary</span>
            <span className="hero-rail-val">No question history · no-store API</span>
          </div>
        </div>
      </section>

      {/* 01 — Introduction / Manifesto */}
      <section className="section band">
        <div className="container">
          <div className="section-bar">
            <span className="micro-label">01 — Introduction</span>
            <span className="micro-index">NO ANSWER KEYS · AI-ONLY</span>
          </div>
          <p className="editorial-statement">
            Most study tools bury simple answers inside noisy chat feeds and store every question
            you ask. Study Guide removes the clutter: four disciplined modes, multi-provider AI
            routing, temporary image handling, and zero persistent history.
          </p>
        </div>
      </section>

      {/* 02 — Four AI Modes (interactive progress split inspired by nueva.tech) */}
      <section className="section band-charcoal">
        <div className="container">
          <div className="section-bar">
            <span className="micro-label">02 — Four AI Modes</span>
            <span className="micro-index">
              0{activeModeIdx + 1} / 0{MODES.length}
            </span>
          </div>

          <div className="modes-progress-track" aria-hidden="true">
            <div className="modes-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>

          <div className="modes-split">
            <div className="modes-index-col" role="tablist" aria-label="Study Guide AI modes">
              {MODES.map((m, idx) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={activeModeIdx === idx}
                  className={`mode-select-row${activeModeIdx === idx ? ' active' : ''}`}
                  onClick={() => setActiveModeIdx(idx)}
                >
                  <span className="mode-select-num">0{idx + 1}</span>
                  <span className="mode-select-title">{m.label}</span>
                </button>
              ))}
            </div>

            <div className="modes-detail-col" role="tabpanel">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <span className="tag-pill tag-pill-red">Mode 0{activeModeIdx + 1}</span>
                <span className="micro-label">{activeMode.outputStyle}</span>
              </div>

              <h2 className="section-title" style={{ fontSize: 'clamp(2rem, 3.4vw, 3rem)' }}>
                {activeMode.tagline}
              </h2>

              <p style={{ fontSize: 15.5, lineHeight: 1.62 }}>{activeMode.description}</p>

              <div>
                <span className="micro-label" style={{ marginBottom: 12 }}>Includes</span>
                <ul className="triangle-bullet-list">
                  {detail.includes.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="best-for-bar">
                <strong style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', fontSize: 10.5, letterSpacing: '0.1em', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>
                  Best For
                </strong>
                {detail.bestFor}
              </div>

              <div>
                <Link to="/app" className="btn btn-primary btn-sm">
                  Open {activeMode.shortLabel} in /app
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 03 — Product Experience (Featured Bento + Live Specimen Reader) */}
      <section className="section band">
        <div className="container">
          <div className="section-bar">
            <span className="micro-label">03 — Product Experience</span>
            <span className="micro-index">WEB /APP + CHROME MV3</span>
          </div>

          <div className="bento-3" style={{ marginBottom: 40 }}>
            <div className="bento-cell">
              <span className="micro-label micro-label-red">Featured Surface</span>
              <h2 className="section-title" style={{ fontSize: 'clamp(2rem, 3.4vw, 3.1rem)' }}>
                Live Desk + Floating Extension
              </h2>
              <p style={{ fontSize: 14.5 }}>
                Use the full-width browser workspace at <code>/app</code> or trigger the
                Shadow-DOM floating assistant on any page with <code>Ctrl+Shift+A</code>. Turning
                OFF cancels pending requests and clears temporary data immediately.
              </p>
              <div style={{ marginTop: 'auto', paddingTop: 10 }}>
                <Link to="/app" className="btn btn-primary btn-sm">
                  Open Workspace
                </Link>
              </div>
            </div>

            <div className="bento-cell">
              <span className="micro-label">Input Capabilities</span>
              <ul className="triangle-bullet-list">
                <li>Text input with character counter and <code>Ctrl+Enter</code> submit</li>
                <li>Drag-and-drop image upload (PNG, JPEG, WebP, GIF · max 4 MB)</li>
                <li>Instant request abort via <code>AbortController</code></li>
                <li>Stale-response rejection on rapid resubmission</li>
                <li>Honest Google Docs canvas detection with copy/paste fallback</li>
              </ul>
            </div>

            <div className="bento-cell">
              <div className="meta-stack">
                <div className="meta-stack-item">
                  <span className="meta-stack-key">Shortcut</span>
                  <span className="meta-stack-val">Ctrl+Shift+A (sole command)</span>
                </div>
                <div className="meta-stack-item">
                  <span className="meta-stack-key">Providers</span>
                  <span className="meta-stack-val">Gemini · Anthropic · OpenAI</span>
                </div>
                <div className="meta-stack-item">
                  <span className="meta-stack-key">Storage</span>
                  <span className="meta-stack-val">0 stored questions / images</span>
                </div>
              </div>
            </div>
          </div>

          <InteractiveDemo />
        </div>
      </section>

      {/* 04 — Intelligent Technology & Disciplines */}
      <section className="section band-charcoal">
        <div className="container">
          <div className="section-bar">
            <span className="micro-label">04 — Intelligent Technology</span>
            <span className="micro-index">EXPRESS + ZOD + MULTI-PROVIDER</span>
          </div>

          <div className="arch-pipeline" style={{ marginBottom: 48 }}>
            <div className="arch-stage">
              <span className="micro-index">01</span>
              <h3>Client Input</h3>
              <p>Text or diagram image from <code>/app</code> or the Manifest V3 Chrome extension.</p>
            </div>
            <div className="arch-stage">
              <span className="micro-index">02</span>
              <h3>Validation &amp; Limits</h3>
              <p>Zod schemas, Helmet, strict CORS, and hashed in-memory rate limits.</p>
            </div>
            <div className="arch-stage">
              <span className="micro-index">03</span>
              <h3>Mode Router</h3>
              <p>Attaches strict system prompts for MCQ, Code, Explanation, or Smart mode.</p>
            </div>
            <div className="arch-stage">
              <span className="micro-index">04</span>
              <h3>Provider Adapter</h3>
              <p>Dispatches to Gemini, Anthropic, or OpenAI with abort propagation and <code>no-store</code> headers.</p>
            </div>
          </div>

          <div className="archive-list">
            {SUBJECT_GROUPS.map((group, idx) => (
              <div key={group.category} className="archive-row">
                <span className="archive-row-num">0{idx + 1}</span>
                <span className="archive-row-title">{group.category}</span>
                <span className="archive-row-desc">{group.items.join(' · ')}</span>
                <span className="tag-pill">AI-Only</span>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 32 }}>
            <Link to="/technology" className="btn btn-secondary btn-sm">
              Inspect Full Architecture →
            </Link>
          </div>
        </div>
      </section>

      {/* 05 — Privacy & Trust */}
      <section className="section band">
        <div className="container">
          <div className="section-bar">
            <span className="micro-label">05 — Privacy &amp; Trust</span>
            <span className="micro-index">ZERO-HISTORY ARCHITECTURE</span>
          </div>

          <div className="ruled-grid-2">
            <div className="ruled-cell">
              <span className="micro-index">P01</span>
              <h3>No Persistent History</h3>
              <p>Zero question logs, answer feeds, or saved images in browser storage or backend databases.</p>
            </div>
            <div className="ruled-cell">
              <span className="micro-index">P02</span>
              <h3>6-Key Storage Allowlist</h3>
              <p>The Chrome extension permits only <code>mode</code>, <code>backendUrl</code>, <code>provider</code>, <code>byokKey</code>, <code>enabled</code>, and <code>clientId</code>.</p>
            </div>
            <div className="ruled-cell">
              <span className="micro-index">P03</span>
              <h3>Redacted Logging &amp; no-store</h3>
              <p>Backend logs strip prompts, images, and API keys; API responses return private <code>no-store</code> headers.</p>
            </div>
            <div className="ruled-cell">
              <span className="micro-index">P04</span>
              <h3>Honest Provider Disclosure</h3>
              <p>Queries forwarded to Google Gemini, Anthropic, or OpenAI are governed by each provider&apos;s own API retention terms.</p>
            </div>
          </div>
        </div>
      </section>

      {/* 06 — Closing CTA Finale */}
      <section className="closing-finale">
        <div className="container">
          <span className="micro-label micro-label-red">06 — Begin Session</span>
          <h2>Ready to Study?</h2>
          <p className="lead" style={{ maxWidth: 520, margin: '0 auto 32px' }}>
            Open the live AI workspace at <code>/app</code> or follow the setup guide to load the
            Manifest V3 extension in Chrome.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, justifyContent: 'center' }}>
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
