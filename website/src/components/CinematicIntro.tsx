import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import '../styles/intro.css';

gsap.registerPlugin(useGSAP);

const INTRO_STORAGE_KEY = 'ocryx_intro_seen_v1';
const WORDMARK_LETTERS = ['O', 'C', 'R', 'Y', 'X'] as const;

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
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const emblemRef = useRef<SVGSVGElement | null>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const exitTweenRef = useRef<gsap.core.Tween | null>(null);
  const exitingRef = useRef(false);

  const dismiss = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    markIntroSeen();

    if (timelineRef.current) {
      timelineRef.current.kill();
      timelineRef.current = null;
    }

    const root = rootRef.current;
    if (!root) {
      setVisible(false);
      return;
    }

    root.style.pointerEvents = 'none';
    exitTweenRef.current = gsap.to(root, {
      opacity: 0,
      duration: 0.28,
      ease: 'power2.out',
      onComplete: () => {
        exitTweenRef.current = null;
        setVisible(false);
      },
    });
  }, []);

  useEffect(() => {
    if (!visible) return;
    markIntroSeen();

    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismiss();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.documentElement.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      if (exitTweenRef.current) {
        exitTweenRef.current.kill();
        exitTweenRef.current = null;
      }
    };
  }, [visible, dismiss]);

  useGSAP(
    () => {
      if (!visible || !rootRef.current || !stageRef.current || !emblemRef.current) {
        return;
      }

      const mm = gsap.matchMedia();

      mm.add(
        {
          reduceMotion: '(prefers-reduced-motion: reduce)',
          isDesktop: '(min-width: 641px)',
          isMobile: '(max-width: 640px)',
        },
        (context) => {
          const { reduceMotion, isDesktop } = context.conditions ?? {};

          if (reduceMotion) {
            setVisible(false);
            return;
          }

          // Compute one-time horizontal centering offset on desktop so the
          // standalone Skull-O opens dead-center, then glides into its
          // balanced horizontal lockup beside OCRYX without layout thrashing.
          let emblemStartX = 0;
          if (isDesktop && stageRef.current && emblemRef.current) {
            const stageRect = stageRef.current.getBoundingClientRect();
            const emblemRect = emblemRef.current.getBoundingClientRect();
            emblemStartX =
              stageRect.left +
              stageRect.width / 2 -
              (emblemRect.left + emblemRect.width / 2);
          }

          const tl = gsap.timeline({
            defaults: { ease: 'power3.out' },
            onComplete: () => {
              if (!exitingRef.current) {
                exitingRef.current = true;
                setVisible(false);
              }
            },
          });

          timelineRef.current = tl;

          // Initial hidden states set immediately before first paint
          gsap.set('.ocryx-intro-backdrop', { opacity: 0, scale: 0.86 });
          gsap.set('.ocryx-intro-aura', { opacity: 0, scale: 0.76 });
          gsap.set('.ocryx-intro-vignette', { opacity: 0.92 });
          gsap.set('.ocryx-intro-emblem', {
            x: isDesktop ? emblemStartX : 0,
            y: isDesktop ? 0 : 18,
            scale: 0.93,
            transformOrigin: '50% 50%',
          });
          gsap.set('.ocryx-intro-trace', {
            strokeDasharray: 1,
            strokeDashoffset: 1,
            opacity: 0,
          });
          gsap.set('.ocryx-intro-rim', {
            strokeDasharray: 1,
            strokeDashoffset: 1,
            opacity: 0,
          });
          gsap.set('.ocryx-intro-ring', { opacity: 0 });
          gsap.set('.ocryx-intro-crown', { opacity: 0, y: -3, transformOrigin: '100px 28px' });
          gsap.set('.ocryx-intro-face', {
            opacity: 0,
            scale: 0.955,
            y: 4,
            transformOrigin: '100px 105px',
          });
          gsap.set('.ocryx-intro-eyes', {
            opacity: 0,
            scale: 0.92,
            transformOrigin: '100px 109px',
          });
          gsap.set('.ocryx-intro-eye-cores', { opacity: 0 });
          gsap.set('.ocryx-intro-wordmark', { opacity: 1 });
          gsap.set('.ocryx-intro-letter', { opacity: 0, y: 16 });
          gsap.set('.ocryx-intro-rule', { scaleX: 0, opacity: 0, transformOrigin: isDesktop ? '0% 50%' : '50% 50%' });
          gsap.set('.ocryx-intro-sub', { opacity: 0, y: 6 });

          // Scene 1 — The Void: subtle crimson depth emerges out of obsidian
          tl.addLabel('void', 0)
            .to(
              '.ocryx-intro-backdrop',
              { opacity: 0.92, scale: 1, duration: 1.05, ease: 'power2.out' },
              'void+=0.08'
            )
            .to(
              '.ocryx-intro-vignette',
              { opacity: 0.65, duration: 1.1, ease: 'power2.out' },
              'void+=0.1'
            );

          // Scene 2 — Formation: precision SVG stroke draw reveals the Skull-O silhouette
          tl.addLabel('form', 0.2)
            .to(
              '.ocryx-intro-trace',
              { opacity: 0.92, duration: 0.22, ease: 'power1.out' },
              'form'
            )
            .to(
              '.ocryx-intro-trace',
              { strokeDashoffset: 0, duration: 1.02, ease: 'power2.inOut' },
              'form'
            )
            .to(
              '.ocryx-intro-ring',
              { opacity: 1, duration: 0.68, ease: 'power2.out' },
              'form+=0.48'
            )
            .to(
              '.ocryx-intro-crown',
              { opacity: 0.94, y: 0, duration: 0.52, ease: 'power3.out' },
              'form+=0.6'
            )
            .to(
              '.ocryx-intro-trace',
              { opacity: 0.14, duration: 0.5, ease: 'power2.out' },
              'form+=0.9'
            )
            .to(
              '.ocryx-intro-rim',
              { opacity: 0.92, strokeDashoffset: 0, duration: 0.52, ease: 'power3.out' },
              'form+=0.76'
            );

          // Scene 3 — Internal Geometry: skull face forms inside the O void
          tl.addLabel('geometry', 0.82)
            .to(
              '.ocryx-intro-face',
              { opacity: 1, scale: 1, y: 0, duration: 0.72, ease: 'power3.out' },
              'geometry'
            )
            .to(
              '.ocryx-intro-emblem',
              { scale: 1, duration: 0.95, ease: 'power3.out' },
              'geometry'
            );

          // Scene 4 — Awakening: controlled crimson eye activation & single light pulse
          tl.addLabel('awaken', 1.32)
            .to(
              '.ocryx-intro-eyes',
              { opacity: 1, scale: 1, duration: 0.42, ease: 'power2.out' },
              'awaken'
            )
            .to(
              '.ocryx-intro-eye-cores',
              { opacity: 1, duration: 0.34, ease: 'power2.out' },
              'awaken+=0.08'
            )
            .to(
              '.ocryx-intro-aura',
              { opacity: 0.62, scale: 1.08, duration: 0.38, ease: 'power2.out' },
              'awaken'
            )
            .to(
              '.ocryx-intro-aura',
              { opacity: 0.24, scale: 1.18, duration: 0.68, ease: 'power3.out' },
              'awaken+=0.38'
            );

          // Scene 5 — Emblem & Wordmark Lockup: Skull-O glides beside OCRYX wordmark
          tl.addLabel('wordmark', 1.78)
            .to(
              '.ocryx-intro-emblem',
              {
                x: 0,
                y: 0,
                scale: 1,
                duration: 0.66,
                ease: 'power4.inOut',
              },
              'wordmark'
            )
            .to(
              '.ocryx-intro-letter',
              {
                opacity: 1,
                y: 0,
                duration: 0.52,
                ease: 'power4.out',
                stagger: { each: 0.055, ease: 'power2.out' },
              },
              'wordmark+=0.18'
            )
            .to(
              '.ocryx-intro-rule',
              { opacity: 0.9, scaleX: 1, duration: 0.5, ease: 'power3.out' },
              'wordmark+=0.38'
            )
            .to(
              '.ocryx-intro-sub',
              { opacity: 1, y: 0, duration: 0.44, ease: 'power3.out' },
              'wordmark+=0.48'
            );

          // Scene 6 — Homepage Transition: single continuous lift into the site
          tl.addLabel('exit', 2.92)
            .to(
              '.ocryx-intro-skip',
              { opacity: 0, duration: 0.2, ease: 'power2.in' },
              'exit'
            )
            .to(
              stageRef.current,
              { opacity: 0, y: -12, scale: 1.02, duration: 0.46, ease: 'power2.inOut' },
              'exit'
            )
            .to(
              rootRef.current,
              {
                opacity: 0,
                duration: 0.52,
                ease: 'power2.inOut',
                onStart: () => {
                  if (rootRef.current) {
                    rootRef.current.style.pointerEvents = 'none';
                  }
                },
              },
              'exit+=0.08'
            );

          return () => {
            tl.kill();
            timelineRef.current = null;
          };
        }
      );

      return () => {
        mm.revert();
      };
    },
    { scope: rootRef, dependencies: [visible] }
  );

  if (!visible) return null;

  return (
    <div
      ref={rootRef}
      className="ocryx-intro"
      role="dialog"
      aria-modal="true"
      aria-label="OCRYX introduction"
    >
      <div className="ocryx-intro-backdrop" aria-hidden="true" />
      <div className="ocryx-intro-vignette" aria-hidden="true" />

      <div ref={stageRef} className="ocryx-intro-stage">
        <div className="ocryx-intro-emblem-wrap">
          <div className="ocryx-intro-aura" aria-hidden="true" />
          <svg
            ref={emblemRef}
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
              <linearGradient id="intro-rim-grad" x1="16" y1="90" x2="184" y2="90" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#D7263D" />
                <stop offset="50%" stopColor="#FF475E" />
                <stop offset="100%" stopColor="#D7263D" />
              </linearGradient>
              <filter id="intro-eye-glow" x="-120%" y="-120%" width="340%" height="340%">
                <feGaussianBlur stdDeviation="3.6" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Scene 2: Normalized SVG perimeter trace outlining the O silhouette */}
            <path
              className="ocryx-intro-trace"
              pathLength="1"
              stroke="#D7263D"
              strokeWidth="1.4"
              strokeLinecap="round"
              d="M100 22C139 22 170 49 175 84L191 91L174 98C169 135 144 160 112 167L107 187L103 166C134 159 156 135 160 100C148 109 136 112 124 112C129 98 140 86 154 78C147 49 126 32 100 32C74 32 53 49 46 78C60 86 71 98 76 112C64 112 52 109 40 100C44 135 66 159 97 166L93 187L88 167C56 160 31 135 26 98L9 91L25 84C30 49 61 22 100 22Z"
            />

            {/* Scene 2b: Solid sculpted O-ring and upper crown horn crests */}
            <path
              className="ocryx-intro-crown"
              fill="#D7263D"
              d="M100 18C76 18 54 27 40 43C56 32 76 26 100 26C124 26 144 32 160 43C146 27 124 18 100 18Z"
            />
            <path
              className="ocryx-intro-ring"
              fillRule="evenodd"
              clipRule="evenodd"
              fill="url(#intro-ring-grad)"
              d="M100 22C139 22 170 49 175 84L191 91L174 98C169 135 144 160 112 167L107 187L103 166C134 159 156 135 160 100C148 109 136 112 124 112C129 98 140 86 154 78C147 49 126 32 100 32C74 32 53 49 46 78C60 86 71 98 76 112C64 112 52 109 40 100C44 135 66 159 97 166L93 187L88 167C56 160 31 135 26 98L9 91L25 84C30 49 61 22 100 22Z"
            />

            {/* Scene 3: Inner sculpted skull geometry */}
            <path
              className="ocryx-intro-face"
              fillRule="evenodd"
              clipRule="evenodd"
              fill="url(#intro-face-grad)"
              d="M62 46C52 60 51 77 61 91C71 98 84 100 94 107C95 96 92 84 82 77C68 68 61 56 62 46ZM138 46C139 56 132 68 118 77C108 84 105 96 106 107C116 100 129 98 139 91C149 77 148 60 138 46ZM42 94C56 101 72 106 88 114L95 117L100 112L105 117L112 114C128 106 144 101 158 94C146 109 132 116 117 120C135 123 144 136 138 151C135 157 128 162 121 164C129 152 129 138 121 130C116 126 109 128 107 136L106 154L103 139L100 176L97 139L94 154L93 136C91 128 84 126 79 130C71 138 71 152 79 164C72 162 65 157 62 151C56 136 65 123 83 120C68 116 54 109 42 94ZM100 118L91 137Q100 132 109 137Z"
            />

            {/* Authentic sharp rim highlights from ocryx-skull-dark.svg */}
            <path
              className="ocryx-intro-rim"
              pathLength="1"
              stroke="url(#intro-rim-grad)"
              strokeWidth="1.25"
              strokeLinecap="round"
              d="M13 91 L43 90 M187 91 L157 90 M64 28 C75 24 87 22 100 22 C113 22 125 24 136 28"
            />

            {/* Scene 4: Restrained crimson eye activation */}
            <g className="ocryx-intro-eyes" filter="url(#intro-eye-glow)">
              <path d="M68 104Q80 106 91 112Q79 114 68 104Z" fill="#D7263D" />
              <path d="M132 104Q120 106 109 112Q121 114 132 104Z" fill="#D7263D" />
              <g className="ocryx-intro-eye-cores">
                <ellipse cx="80" cy="109.2" rx="4.4" ry="1.7" transform="rotate(18 80 109.2)" fill="#FF6B7D" />
                <ellipse cx="120" cy="109.2" rx="4.4" ry="1.7" transform="rotate(-18 120 109.2)" fill="#FF6B7D" />
              </g>
            </g>
          </svg>
        </div>

        {/* Scene 5: Complete OCRYX wordmark beside standalone Skull-O symbol */}
        <div className="ocryx-intro-wordmark">
          <p className="ocryx-intro-title" aria-label="OCRYX">
            {WORDMARK_LETTERS.map((letter) => (
              <span key={letter} className="ocryx-intro-letter" aria-hidden="true">
                {letter}
              </span>
            ))}
          </p>
          <span className="ocryx-intro-rule" aria-hidden="true" />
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
