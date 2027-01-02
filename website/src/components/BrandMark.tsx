import { useId } from 'react';

export interface BrandMarkProps {
  size?: number;
  variant?: 'dark' | 'light';
  glow?: boolean;
  className?: string;
}

/**
 * Centralized OCRYX O-shaped skull vector mark.
 * Used across navbar, footer, homepage, auth/settings headers, loading states, and intro.
 */
export function BrandMark({
  size = 24,
  variant = 'dark',
  glow = false,
  className,
}: BrandMarkProps) {
  const uid = useId().replace(/:/g, '');
  const ringId = `ocryx-ring-${uid}`;
  const faceId = `ocryx-face-${uid}`;
  const glowId = `ocryx-glow-${uid}`;

  const isLight = variant === 'light';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ringId} x1="100" y1="16" x2="100" y2="188" gradientUnits="userSpaceOnUse">
          {isLight ? (
            <>
              <stop offset="0%" stopColor="#9A001B" />
              <stop offset="40%" stopColor="#780014" />
              <stop offset="100%" stopColor="#2A0B11" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#D7263D" />
              <stop offset="30%" stopColor="#B00020" />
              <stop offset="72%" stopColor="#780014" />
              <stop offset="100%" stopColor="#42121B" />
            </>
          )}
        </linearGradient>
        <linearGradient id={faceId} x1="100" y1="54" x2="100" y2="178" gradientUnits="userSpaceOnUse">
          {isLight ? (
            <>
              <stop offset="0%" stopColor="#B00020" />
              <stop offset="52%" stopColor="#780014" />
              <stop offset="100%" stopColor="#26080E" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#D7263D" />
              <stop offset="48%" stopColor="#B00020" />
              <stop offset="100%" stopColor="#4E0815" />
            </>
          )}
        </linearGradient>
        {glow && (
          <filter id={glowId} x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        )}
      </defs>

      {/* Upper crown horn crests */}
      <path
        fill={isLight ? '#B00020' : '#D7263D'}
        opacity="0.92"
        d="M100 18C76 18 54 27 40 43C56 32 76 26 100 26C124 26 144 32 160 43C146 27 124 18 100 18Z"
      />

      {/* Primary O-shaped outer ring with temple spikes and split bottom jaw points */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        fill={`url(#${ringId})`}
        d="M100 22C139 22 170 49 175 84L191 91L174 98C169 135 144 160 112 167L107 187L103 166C134 159 156 135 160 100C148 109 136 112 124 112C129 98 140 86 154 78C147 49 126 32 100 32C74 32 53 49 46 78C60 86 71 98 76 112C64 112 52 109 40 100C44 135 66 159 97 166L93 187L88 167C56 160 31 135 26 98L9 91L25 84C30 49 61 22 100 22Z"
      />

      {/* Inner sculpted skull: O-void brow arches, cheekbones, nasal cavity, and sharp fangs */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        fill={`url(#${faceId})`}
        d="M62 46C52 60 51 77 61 91C71 98 84 100 94 107C95 96 92 84 82 77C68 68 61 56 62 46ZM138 46C139 56 132 68 118 77C108 84 105 96 106 107C116 100 129 98 139 91C149 77 148 60 138 46ZM42 94C56 101 72 106 88 114L95 117L100 112L105 117L112 114C128 106 144 101 158 94C146 109 132 116 117 120C135 123 144 136 138 151C135 157 128 162 121 164C129 152 129 138 121 130C116 126 109 128 107 136L106 154L103 139L100 176L97 139L94 154L93 136C91 128 84 126 79 130C71 138 71 152 79 164C72 162 65 157 62 151C56 136 65 123 83 120C68 116 54 109 42 94ZM100 118L91 137Q100 132 109 137Z"
      />

      {/* Slanted predatory crimson eyes */}
      <g filter={glow ? `url(#${glowId})` : undefined}>
        <path d="M68 104Q80 106 91 112Q79 114 68 104Z" fill="#D7263D" />
        <path d="M132 104Q120 106 109 112Q121 114 132 104Z" fill="#D7263D" />
        <ellipse
          cx="80"
          cy="109.2"
          rx="4.4"
          ry="1.7"
          transform="rotate(18 80 109.2)"
          fill={isLight ? '#090909' : '#FF6B7D'}
        />
        <ellipse
          cx="120"
          cy="109.2"
          rx="4.4"
          ry="1.7"
          transform="rotate(-18 120 109.2)"
          fill={isLight ? '#090909' : '#FF6B7D'}
        />
      </g>
    </svg>
  );
}

export function OcryxWordmark({
  size = 24,
  variant = 'dark',
}: {
  size?: number;
  variant?: 'dark' | 'light';
}) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: Math.round(size * 0.42),
        fontFamily: 'var(--font-display)',
        fontWeight: 800,
        fontSize: Math.round(size * 0.92),
        letterSpacing: '0.06em',
        lineHeight: 1,
        textTransform: 'uppercase',
        color: variant === 'light' ? '#090909' : 'var(--text-primary)',
      }}
    >
      <BrandMark size={size} variant={variant} />
      <span>OCRYX</span>
    </span>
  );
}
