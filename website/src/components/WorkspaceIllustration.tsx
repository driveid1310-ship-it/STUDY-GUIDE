export function WorkspaceIllustration() {
  return (
    <figure
      style={{
        margin: 0,
        border: '1px solid #C2AA84',
        borderRadius: 'var(--radius-md)',
        background: '#FFF9F1',
        overflow: 'hidden',
        boxShadow: '0 18px 42px rgba(59, 16, 27, 0.08)',
      }}
      aria-label="STUDY GUIDE academic specimen folio illustration"
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 16px',
          background: '#3B101B',
          color: '#F5EBDD',
          fontFamily: 'var(--font-mono)',
          fontSize: 10.5,
          letterSpacing: '0.09em',
          textTransform: 'uppercase',
        }}
      >
        <span>Plate I · Study Folio</span>
        <span>Ctrl+Shift+A</span>
      </div>

      <svg
        viewBox="0 0 460 330"
        width="100%"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Editorial folio diagram illustrating mode selection, prompt text, diagram attachment, and structured answer output"
      >
        <rect width="460" height="330" fill="#FFF9F1" />

        {/* Subtle ruled paper lines */}
        <path
          d="M28 54H432M28 192H432"
          stroke="#D9C5A5"
          strokeWidth="1"
        />

        {/* Mode tabs strip */}
        <text x="28" y="38" fill="#6E263D" fontSize="10.5" fontFamily="monospace" fontWeight="700" letterSpacing="1.2">
          I. MCQ
        </text>
        <rect x="24" y="45" width="52" height="2" fill="#6E263D" />
        <text x="112" y="38" fill="#73605B" fontSize="10.5" fontFamily="monospace" letterSpacing="1">
          II. CODE
        </text>
        <text x="198" y="38" fill="#73605B" fontSize="10.5" fontFamily="monospace" letterSpacing="1">
          III. EXPLAIN
        </text>
        <text x="312" y="38" fill="#73605B" fontSize="10.5" fontFamily="monospace" letterSpacing="1">
          IV. SMART
        </text>

        {/* Specimen question */}
        <text x="28" y="82" fill="#8C4833" fontSize="10" fontFamily="monospace" letterSpacing="1">
          SPECIMEN PROMPT · BIOLOGY
        </text>
        <text x="28" y="108" fill="#3B101B" fontSize="16" fontFamily="Georgia, serif" fontWeight="600">
          Which organelle drives oxidative
        </text>
        <text x="28" y="130" fill="#3B101B" fontSize="16" fontFamily="Georgia, serif" fontWeight="600">
          phosphorylation in eukaryotes?
        </text>
        <text x="28" y="158" fill="#61504C" fontSize="12" fontFamily="sans-serif">
          A) Golgi apparatus   B) Mitochondria
        </text>
        <text x="28" y="176" fill="#61504C" fontSize="12" fontFamily="sans-serif">
          C) Lysosome          D) Peroxisome
        </text>

        {/* Output Folio Box */}
        <rect x="28" y="212" width="404" height="72" rx="4" fill="#F5EBDD" stroke="#C2AA84" />
        <rect x="28" y="212" width="4" height="72" fill="#46533B" />
        <text x="48" y="236" fill="#46533B" fontSize="10" fontFamily="monospace" fontWeight="700" letterSpacing="1.1">
          DIRECT RESPONSE · MCQ ONLY
        </text>
        <text x="48" y="266" fill="#3B101B" fontSize="22" fontFamily="Georgia, serif" fontWeight="600">
          B. Mitochondria
        </text>

        {/* Diagram attachment stamp */}
        <rect x="330" y="226" width="84" height="44" rx="3" fill="#FFF9F1" stroke="#D9C5A5" />
        <circle cx="352" cy="248" r="10" stroke="#C47B64" strokeWidth="1.2" />
        <path d="M346 250C349 245 355 245 358 250" stroke="#C47B64" strokeWidth="1.2" />
        <text x="369" y="245" fill="#61504C" fontSize="8.5" fontFamily="monospace">IMG</text>
        <text x="369" y="256" fill="#46533B" fontSize="8.5" fontFamily="monospace">OK</text>

        {/* Footer colophon inside plate */}
        <line x1="28" y1="302" x2="432" y2="302" stroke="#E9DCD0" />
        <text x="28" y="317" fill="#73605B" fontSize="9.5" fontFamily="monospace">
          cache-control: no-store · historyStored: false
        </text>
        <text x="432" y="317" textAnchor="end" fill="#8C4833" fontSize="9.5" fontFamily="monospace">
          SAMPLE
        </text>
      </svg>
    </figure>
  );
}
