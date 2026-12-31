export function WorkspaceIllustration() {
  return (
    <div
      style={{
        border: '1px solid #30272A',
        background: '#0F0C0D',
        position: 'relative',
      }}
      aria-label="Abstract academic intelligence lattice graphic"
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 16px',
          borderBottom: '1px solid #30272A',
          fontFamily: 'var(--font-mono)',
          fontSize: 10,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: '#A6A0A0',
        }}
      >
        <span>SYS · INTELLIGENCE MATRIX</span>
        <span style={{ color: '#D7263D' }}>CTRL+SHIFT+A</span>
      </div>

      <svg
        viewBox="0 0 420 380"
        width="100%"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Geometric knowledge network diagram in obsidian black and blood red"
      >
        <rect width="420" height="380" fill="#0B090A" />

        {/* Orthogonal CAD Lattice */}
        <path
          d="M0 76H420M0 152H420M0 228H420M0 304H420M84 0V380M168 0V380M252 0V380M336 0V380"
          stroke="#30272A"
          strokeWidth="0.8"
          strokeOpacity="0.6"
        />

        {/* Concentric Architectural Frames */}
        <rect x="64" y="44" width="292" height="292" stroke="#45232C" strokeWidth="1" />
        <rect x="108" y="88" width="204" height="204" stroke="#780014" strokeWidth="1" />
        <path d="M210 26L364 190L210 354L56 190L210 26Z" stroke="#B00020" strokeWidth="1" strokeOpacity="0.7" />
        <path d="M210 72L318 190L210 308L102 190L210 72Z" fill="#42121B" fillOpacity="0.5" stroke="#D7263D" strokeWidth="1.2" />

        {/* Diagonal Routing Vectors */}
        <line x1="64" y1="44" x2="356" y2="336" stroke="#30272A" strokeWidth="1" />
        <line x1="356" y1="44" x2="64" y2="336" stroke="#30272A" strokeWidth="1" />

        {/* Core Focal Node */}
        <rect x="192" y="172" width="36" height="36" transform="rotate(45 210 190)" fill="#B00020" />
        <rect x="204" y="184" width="12" height="12" transform="rotate(45 210 190)" fill="#F2EEEE" />

        {/* Cardinal Mode Labels */}
        <text x="210" y="20" textAnchor="middle" fill="#F2EEEE" fontSize="9.5" fontFamily="monospace" letterSpacing="1.8">
          01 / MCQ
        </text>
        <text x="410" y="194" textAnchor="end" fill="#A6A0A0" fontSize="9" fontFamily="monospace" letterSpacing="1.2">
          02 / CODE
        </text>
        <text x="210" y="370" textAnchor="middle" fill="#A6A0A0" fontSize="9.5" fontFamily="monospace" letterSpacing="1.6">
          03 / EXPLAIN
        </text>
        <text x="10" y="194" textAnchor="start" fill="#D7263D" fontSize="9" fontFamily="monospace" letterSpacing="1.2">
          04 / SMART
        </text>

        {/* Registration Crosshairs */}
        <path d="M58 44H70M64 38V50" stroke="#D7263D" strokeWidth="1" />
        <path d="M350 44H362M356 38V50" stroke="#D7263D" strokeWidth="1" />
        <path d="M58 336H70M64 330V342" stroke="#D7263D" strokeWidth="1" />
        <path d="M350 336H362M356 330V342" stroke="#D7263D" strokeWidth="1" />
      </svg>
    </div>
  );
}
