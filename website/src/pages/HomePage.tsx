import { useState } from 'react';
import { BrandMark } from '../components/BrandMark';
import { InteractiveDemo } from '../components/InteractiveDemo';
import { MODES, SUBJECT_GROUPS } from '../lib/constants';
import { Link, usePageMeta } from '../lib/router';
import type { StudyMode } from '../lib/types';
import '../styles/home.css';

interface PreviewSnippet {
  id: StudyMode;
  tabLabel: string;
  providerLabel: string;
  prompt: string;
  answerLabel: string;
  kind: 'mcq' | 'code' | 'text';
  answer: string;
  note?: string;
}

const HERO_PREVIEWS: PreviewSnippet[] = [
  {
    id: 'mcq',
    tabLabel: 'MCQ',
    providerLabel: 'Gemini',
    prompt:
      'Which organelle is primarily responsible for ATP synthesis in eukaryotic cells?\nA) Golgi apparatus  B) Mitochondria  C) Lysosome  D) Peroxisome',
    answerLabel: 'MCQ Only output',
    kind: 'mcq',
    answer: 'B. Mitochondria',
  },
  {
    id: 'code',
    tabLabel: 'Code',
    providerLabel: 'Claude',
    prompt: 'Write an iterative binary search in Python returning index or -1.',
    answerLabel: 'Code output',
    kind: 'code',
    answer: `def binary_search(nums: list[int], target: int) -> int:
    left, right = 0, len(nums) - 1
    while left <= right:
        mid = left + (right - left) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1`,
    note: 'Time O(log n) · Space O(1)',
  },
  {
    id: 'explanation',
    tabLabel: 'Explain',
    providerLabel: 'OpenAI',
    prompt: 'Why do hash table lookups average O(1) time?',
    answerLabel: 'Structured explanation',
    kind: 'text',
    answer:
      'A hash function maps each key directly to a bucket index (hash(key) % capacity) in constant time. With a low load factor, lookup inspects one bucket instead of scanning every element. Heavy collisions degrade lookup to O(n), prevented by resizing and rehashing.',
  },
  {
    id: 'smart',
    tabLabel: 'Smart',
    providerLabel: 'Auto-route',
    prompt: 'Which sort guarantees O(n log n) worst-case time? A) Quick B) Merge C) Bubble D) Insertion',
    answerLabel: 'Detected type: mcq',
    kind: 'mcq',
    answer: 'B. Merge Sort',
  },
];

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Sign in and connect a provider',
    desc: 'Authenticate with Google and save your Gemini, OpenAI, or Anthropic Claude API key in your encrypted account vault.',
  },
  {
    num: '02',
    title: 'Choose a mode and submit',
    desc: 'Paste a question or upload a study diagram in /app, or open the Chrome MV3 assistant with Ctrl+Shift+A.',
  },
  {
    num: '03',
    title: 'Read, copy, and clear',
    desc: 'Get structured output that matches your selected mode with zero stored question or image history.',
  },
];

const AI_PROVIDERS = [
  {
    name: 'Google Gemini',
    vendor: 'Google AI Studio',
    desc: 'Connect your Gemini API key to route text and diagram questions directly through Google Gemini models.',
  },
  {
    name: 'OpenAI',
    vendor: 'OpenAI Platform',
    desc: 'Use your own OpenAI API key across all four study modes with synchronized default-provider selection.',
  },
  {
    name: 'Anthropic Claude',
    vendor: 'Anthropic Console',
    desc: 'Attach your Claude API key for careful step-by-step explanations, code review, and structured answers.',
  },
];

const PLATFORM_FEATURES = [
  {
    title: 'Web workspace and Chrome MV3 extension',
    desc: 'Work in the full browser desk at /app or toggle the Shadow-DOM floating assistant on any page with Ctrl+Shift+A.',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <rect x="3" y="4" width="18" height="14" />
        <path d="M8 21h8M12 18v3" />
      </svg>
    ),
  },
  {
    title: 'Text and diagram image input',
    desc: 'Submit typed prompts with Ctrl+Enter or drag and drop PNG, JPEG, WebP, or GIF study images up to 4 MB.',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" />
        <path d="M3 16l5-5 4 4 3-3 6 6" />
        <circle cx="8.5" cy="8.5" r="1.5" />
      </svg>
    ),
  },
  {
    title: 'Request cancellation and stale rejection',
    desc: 'Cancel slow requests via AbortController and discard late responses automatically if you submit a new question.',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M15 9l-6 6M9 9l6 6" />
      </svg>
    ),
  },
  {
    title: 'Google Docs fallback support',
    desc: 'When canvas-rendered documents prevent direct selection, OCRYX provides a clean manual copy and paste flow.',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M6 3h9l4 4v14H6V3z" />
        <path d="M14 3v5h5M9 13h6M9 17h4" />
      </svg>
    ),
  },
];

const PRIVACY_POINTS = [
  {
    title: 'Encrypted API-key storage',
    desc: 'Provider keys are encrypted at rest on the backend using AES-256-GCM and are never returned to the browser.',
  },
  {
    title: 'Google account authentication',
    desc: 'Sign in with Google to isolate API connections and sync your default provider across browser and extension.',
  },
  {
    title: 'Account-specific AI settings',
    desc: 'Switching Google accounts loads that account’s own connected providers and default selection without mixing keys.',
  },
  {
    title: 'User-controlled provider selection',
    desc: 'Switch between Gemini, OpenAI, and Claude anytime from /settings without re-entering saved credentials.',
  },
];

function ModeIcon({ id }: { id: StudyMode }) {
  if (id === 'mcq') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <rect x="4" y="4" width="16" height="16" />
        <path d="M8 12l2.5 2.5L16 9" />
      </svg>
    );
  }
  if (id === 'code') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14" />
      </svg>
    );
  }
  if (id === 'explanation') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 0-3 3V4z" />
        <path d="M9 9h6M9 13h5" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M12 3l8 9-8 9-8-9 8-9z" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

export function HomePage() {
  usePageMeta(
    'OCRYX — Academic AI Intelligence',
    'Focused academic workspace and Chrome MV3 extension for MCQs, clean code, and step-by-step explanations with Gemini, OpenAI, and Anthropic Claude.'
  );

  const [previewIdx, setPreviewIdx] = useState(0);
  const activePreview = HERO_PREVIEWS[previewIdx] ?? HERO_PREVIEWS[0]!;

  return (
    <div className="oc-home">
      {/* Hero */}
      <section className="oc-hero" aria-labelledby="oc-hero-heading">
        <div className="oc-home-inner oc-hero-grid">
          <div className="oc-hero-copy">
            <div className="oc-hero-brand">
              <BrandMark size={24} />
              <span className="oc-hero-brand-name">OCRYX</span>
              <span className="oc-hero-brand-divider" aria-hidden="true" />
              <span className="oc-hero-brand-note">Web workspace &amp; Chrome MV3</span>
            </div>

            <h1 id="oc-hero-heading" className="oc-hero-title">
              Focused AI answers for serious study
            </h1>

            <p className="oc-hero-lede">
              Solve multiple-choice questions, write and debug code, and break down complex
              concepts across four strict response modes—using your own Gemini, OpenAI, or Claude
              key with zero stored question history.
            </p>

            <div className="oc-hero-actions">
              <Link to="/app" className="btn btn-primary">
                Launch Workspace
              </Link>
              <Link to="/product" className="btn btn-secondary">
                Learn about OCRYX
              </Link>
            </div>

            <div className="oc-hero-facts">
              <div className="oc-hero-fact">
                <span className="oc-hero-fact-label">Modes</span>
                <span className="oc-hero-fact-value">MCQ Only, Code, Explanation, Smart</span>
              </div>
              <div className="oc-hero-fact">
                <span className="oc-hero-fact-label">Extension shortcut</span>
                <span className="oc-hero-fact-value">Ctrl+Shift+A</span>
              </div>
              <div className="oc-hero-fact">
                <span className="oc-hero-fact-label">History</span>
                <span className="oc-hero-fact-value">None stored</span>
              </div>
            </div>
          </div>

          <aside className="oc-preview" aria-label="OCRYX workspace preview">
            <div className="oc-preview-chrome">
              <div className="oc-preview-chrome-left">
                <BrandMark size={16} />
                <span>/app workspace preview</span>
              </div>
              <span className="oc-preview-tag">Sample</span>
            </div>

            <div className="oc-preview-tabs" role="tablist" aria-label="Preview study mode">
              {HERO_PREVIEWS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={previewIdx === idx}
                  className="oc-preview-tab"
                  onClick={() => setPreviewIdx(idx)}
                >
                  {item.tabLabel}
                </button>
              ))}
            </div>

            <div className="oc-preview-body" role="tabpanel">
              <div className="oc-preview-label-row">
                <span>Prompt</span>
                <span>Text or diagram input</span>
              </div>
              <div className="oc-preview-prompt">{activePreview.prompt}</div>

              <div className="oc-preview-answer">
                <div className="oc-preview-answer-head">
                  <span>{activePreview.answerLabel}</span>
                  <span>Static sample</span>
                </div>
                {activePreview.kind === 'mcq' && (
                  <div className="oc-preview-answer-mcq">{activePreview.answer}</div>
                )}
                {activePreview.kind === 'code' && (
                  <pre className="oc-preview-answer-code">
                    <code>{activePreview.answer}</code>
                  </pre>
                )}
                {activePreview.kind === 'text' && (
                  <p className="oc-preview-answer-text">{activePreview.answer}</p>
                )}
                {activePreview.note && (
                  <span className="oc-preview-answer-head" style={{ color: 'var(--home-ink-muted)' }}>
                    {activePreview.note}
                  </span>
                )}
              </div>
            </div>

            <div className="oc-preview-footer">
              <span className="oc-preview-provider">
                <span className="oc-status-dot" aria-hidden="true" />
                Provider route: {activePreview.providerLabel}
              </span>
              <span>no-store response</span>
            </div>
          </aside>
        </div>
      </section>

      {/* Four Modes */}
      <section className="oc-band oc-band-surface" aria-labelledby="oc-modes-heading">
        <div className="oc-home-inner">
          <div className="oc-section-head-split">
            <div className="oc-section-head">
              <span className="oc-kicker">Four response contracts</span>
              <h2 id="oc-modes-heading" className="oc-h2">
                Output shaped for the question in front of you
              </h2>
              <p className="oc-section-copy">
                Instead of one generic chat feed, OCRYX attaches a dedicated formatting contract to
                every request so answers stay concise, readable, and easy to act on.
              </p>
            </div>
            <Link to="/features" className="btn btn-secondary btn-sm">
              Explore all features
            </Link>
          </div>

          <div className="oc-modes-grid">
            {MODES.map((mode) => (
              <article key={mode.id} className="oc-mode-card">
                <div className="oc-mode-icon">
                  <ModeIcon id={mode.id} />
                </div>
                <h3 className="oc-mode-title">{mode.label}</h3>
                <span className="oc-mode-output">{mode.outputStyle}</span>
                <p className="oc-mode-desc">{mode.description}</p>
                <Link to="/app" className="oc-mode-link">
                  Open {mode.shortLabel}
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Specimen */}
      <section className="oc-band" aria-labelledby="oc-demo-heading">
        <div className="oc-home-inner">
          <div className="oc-section-head">
            <span className="oc-kicker">Interactive preview</span>
            <h2 id="oc-demo-heading" className="oc-h2">
              Compare how each mode formats the same study flow
            </h2>
            <p className="oc-section-copy">
              Inspect static sample outputs across MCQ Only, Code, Explanation, and Smart modes
              before launching the live workspace.
            </p>
          </div>

          <InteractiveDemo />
        </div>
      </section>

      {/* How It Works */}
      <section className="oc-band oc-band-surface" aria-labelledby="oc-steps-heading">
        <div className="oc-home-inner">
          <div className="oc-section-head">
            <span className="oc-kicker">How it works</span>
            <h2 id="oc-steps-heading" className="oc-h2">
              Three steps from question to answer
            </h2>
            <p className="oc-section-copy">
              Your account stores encrypted provider connections and preferences. Your questions
              and uploaded images are never saved as study history.
            </p>
          </div>

          <div className="oc-steps">
            {WORKFLOW_STEPS.map((step) => (
              <div key={step.num} className="oc-step">
                <span className="oc-step-num">{step.num}</span>
                <h3 className="oc-step-title">{step.title}</h3>
                <p className="oc-step-desc">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AI Providers */}
      <section className="oc-band" aria-labelledby="oc-providers-heading">
        <div className="oc-home-inner">
          <div className="oc-section-head-split">
            <div className="oc-section-head">
              <span className="oc-kicker">Multi-provider routing</span>
              <h2 id="oc-providers-heading" className="oc-h2">
                Bring your own key across three AI providers
              </h2>
              <p className="oc-section-copy">
                Connect one or multiple providers in your account settings and choose a default
                across all four study modes.
              </p>
            </div>
            <Link to="/settings" className="btn btn-secondary btn-sm">
              Manage API keys
            </Link>
          </div>

          <div className="oc-providers-grid">
            {AI_PROVIDERS.map((provider) => (
              <article key={provider.name} className="oc-provider-card">
                <div className="oc-provider-top">
                  <h3 className="oc-provider-name">{provider.name}</h3>
                </div>
                <span className="oc-provider-vendor">{provider.vendor}</span>
                <p className="oc-provider-desc">{provider.desc}</p>
              </article>
            ))}
          </div>

          <p className="oc-provider-note">
            OCRYX integrates with official provider APIs using your own credentials. It is an
            independent product and is not affiliated with, endorsed by, or partnered with Google,
            OpenAI, or Anthropic.
          </p>
        </div>
      </section>

      {/* Features & Subjects */}
      <section className="oc-band oc-band-surface" aria-labelledby="oc-features-heading">
        <div className="oc-home-inner">
          <div className="oc-section-head">
            <span className="oc-kicker">Built for real study sessions</span>
            <h2 id="oc-features-heading" className="oc-h2">
              Practical controls across web and extension
            </h2>
          </div>

          <div className="oc-features-grid">
            {PLATFORM_FEATURES.map((feature) => (
              <article key={feature.title} className="oc-feature-item">
                <div className="oc-feature-icon">{feature.icon}</div>
                <div className="oc-feature-content">
                  <h3 className="oc-feature-title">{feature.title}</h3>
                  <p className="oc-feature-desc">{feature.desc}</p>
                </div>
              </article>
            ))}
          </div>

          <div className="oc-subjects-grid" aria-label="Supported academic subjects">
            {SUBJECT_GROUPS.map((group) => (
              <div key={group.category} className="oc-subject-group">
                <h3 className="oc-subject-title">{group.category}</h3>
                <p className="oc-subject-list">{group.items.join(', ')}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust & Privacy */}
      <section className="oc-band" aria-labelledby="oc-privacy-heading">
        <div className="oc-home-inner oc-privacy-layout">
          <div className="oc-section-head" style={{ marginBottom: 0 }}>
            <span className="oc-kicker">Security and privacy</span>
            <h2 id="oc-privacy-heading" className="oc-h2">
              Encrypted credentials, zero question history
            </h2>
            <p className="oc-section-copy">
              Your prompts, responses, and temporary diagram images are handled ephemerally. Only
              account authentication, encrypted provider keys, and provider preferences are saved.
            </p>
            <div style={{ paddingTop: 12 }}>
              <Link to="/privacy" className="btn btn-secondary btn-sm">
                Read privacy details
              </Link>
            </div>
            <div className="oc-privacy-disclosure">
              Prompts routed to Google Gemini, OpenAI, or Anthropic Claude are processed under each
              provider’s own API data-retention policy.
            </div>
          </div>

          <div className="oc-privacy-list">
            {PRIVACY_POINTS.map((item) => (
              <div key={item.title} className="oc-privacy-cell">
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="oc-final-cta" aria-labelledby="oc-cta-heading">
        <div className="oc-home-inner oc-final-cta-inner">
          <div className="oc-final-cta-copy">
            <h2 id="oc-cta-heading" className="oc-final-cta-title">
              Ready to study with OCRYX
            </h2>
            <p className="oc-section-copy">
              Open the web workspace to submit your first question, or connect your preferred AI
              provider in account settings.
            </p>
          </div>
          <div className="oc-final-cta-actions">
            <Link to="/app" className="btn btn-primary">
              Launch Workspace
            </Link>
            <Link to="/settings" className="btn btn-secondary">
              Connect AI Provider
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
