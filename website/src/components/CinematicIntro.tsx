import { useCallback, useEffect, useState } from 'react';
import '../styles/intro.css';

const INTRO_STORAGE_KEY = 'ocryx_intro_seen_v1';
const EXIT_START_MS = 2900;
const UNMOUNT_MS = 3450;

function shouldPlayIntro(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return false;
  }
  try {
    return window.sessionStorage.getItem(INTRO_STORAGE_KEY) !== '1';
  } catch {
    return false;
  }
}

function markIntroSeen(): void {
  try {
    window.sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
  } catch {
    // Ignore storage access errors in restricted browsing modes.
  }
}

export function CinematicIntro() {
  const [visible, setVisible] = useState<boolean>(() => shouldPlayIntro());
  const [exiting, setExiting] = useState(false);

  const dismiss = useCallback(() => {
    markIntroSeen();
    setExiting(true);
    window.setTimeout(() => setVisible(false), 450);
  }, []);

  useEffect(() => {
    if (!visible) return;
    markIntroSeen();

    const exitTimer = window.setTimeout(() => setExiting(true), EXIT_START_MS);
    const doneTimer = window.setTimeout(() => setVisible(false), UNMOUNT_MS);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        window.clearTimeout(exitTimer);
        window.clearTimeout(doneTimer);
        dismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, dismiss]);

  if (!visible) return null;

  return (
    <div
      className={`ocryx-intro${exiting ? ' is-exiting' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="OCRYX introduction"
    >
      <div className="ocryx-intro-backdrop" aria-hidden="true" />

      <div className="ocryx-intro-stage">
        <svg
          className="ocryx-intro-emblem"
          viewBox="0 0 200 200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="intro-ring-grad" x1="100" y1="16" x2="100" y2="188" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#D7263D" />
              <stop offset="30%" stopColor="#B00020" />
              <stop offset="72%" stopColor="#780014" />
              <stop offset="100%" stopColor="#42121B" />
            </linearGradient>
            <linearGradient id="intro-face-grad" x1="100" y1="54" x2="100" y2="178" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#D7263D" />
              <stop offset="48%" stopColor="#B00020" />
              <stop offset="100%" stopColor="#4E0815" />
            </linearGradient>
            <filter id="intro-eye-glow" x="-120%" y="-120%" width="340%" height="340%">
              <feGaussianBlur stdDeviation="4.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Phase 2: Crimson light trace outlining the O silhouette */}
          <path
            className="ocryx-intro-trace"
            stroke="#D7263D"
            strokeWidth="1.6"
            strokeLinecap="round"
            d="M100 22C139 22 170 49 175 84L191 91L174 98C169 135 144 160 112 167L107 187L103 166C134 159 156 135 160 100C148 109 136 112 124 112C129 98 140 86 154 78C147 49 126 32 100 32C74 32 53 49 46 78C60 86 71 98 76 112C64 112 52 109 40 100C44 135 66 159 97 166L93 187L88 167C56 160 31 135 26 98L9 91L25 84C30 49 61 22 100 22Z"
          />

          {/* Phase 2b: Solid sculpted O-ring and crown horns */}
          <g className="ocryx-intro-ring">
            <path
              fill="#D7263D"
              opacity="0.92"
              d="M100 18C76 18 54 27 40 43C56 32 76 26 100 26C124 26 144 32 160 43C146 27 124 18 100 18Z"
            />
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              fill="url(#intro-ring-grad)"
              d="M100 22C139 22 170 49 175 84L191 91L174 98C169 135 144 160 112 167L107 187L103 166C134 159 156 135 160 100C148 109 136 112 124 112C129 98 140 86 154 78C147 49 126 32 100 32C74 32 53 49 46 78C60 86 71 98 76 112C64 112 52 109 40 100C44 135 66 159 97 166L93 187L88 167C56 160 31 135 26 98L9 91L25 84C30 49 61 22 100 22Z"
            />
          </g>

          {/* Phase 3: Inner skull facial geometry emerges */}
          <path
            className="ocryx-intro-face"
            fillRule="evenodd"
            clipRule="evenodd"
            fill="url(#intro-face-grad)"
            d="M62 46C52 60 51 77 61 91C71 98 84 100 94 107C95 96 92 84 82 77C68 68 61 56 62 46ZM138 46C139 56 132 68 118 77C108 84 105 96 106 107C116 100 129 98 139 91C149 77 148 60 138 46ZM42 94C56 101 72 106 88 114L95 117L100 112L105 117L112 114C128 106 144 101 158 94C146 109 132 116 117 120C135 123 144 136 138 151C135 157 128 162 121 164C129 152 129 138 121 130C116 126 109 128 107 136L106 154L103 139L100 176L97 139L94 154L93 136C91 128 84 126 79 130C71 138 71 152 79 164C72 162 65 157 62 151C56 136 65 123 83 120C68 116 54 109 42 94ZM100 118L91 137Q100 132 109 137Z"
          />

          {/* Phase 4: Controlled blood-red eye activation */}
          <g className="ocryx-intro-eyes" filter="url(#intro-eye-glow)">
            <path d="M68 104Q80 106 91 112Q79 114 68 104Z" fill="#D7263D" />
            <path d="M132 104Q120 106 109 112Q121 114 132 104Z" fill="#D7263D" />
            <ellipse cx="80" cy="109.2" rx="4.4" ry="1.7" transform="rotate(18 80 109.2)" fill="#FF6B7D" />
            <ellipse cx="120" cy="109.2" rx="4.4" ry="1.7" transform="rotate(-18 120 109.2)" fill="#FF6B7D" />
          </g>
        </svg>

        {/* Phase 6: Refined OCRYX wordmark */}
        <div className="ocryx-intro-wordmark">
          <p className="ocryx-intro-title">OCRYX</p>
          <span className="ocryx-intro-sub">Academic AI Intelligence</span>
        </div>
      </div>

      <button
        type="button"
        className="ocryx-intro-skip"
        onClick={dismiss}
        aria-label="Skip intro animation"
      >
        Skip Intro
      </button>
    </div>
  );
}
