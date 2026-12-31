export function WorkspaceIllustration() {
  return (
    <div
      style={{
        border: '1px solid var(--border-strong)',
        borderRadius: 'var(--radius-lg)',
        background: 'var(--surface)',
        overflow: 'hidden',
        boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
      }}
      aria-label="STUDY GUIDE assistant workspace preview diagram"
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 14px',
          background: 'var(--bg-subtle)',
          borderBottom: '1px solid var(--border)',
          fontFamily: 'var(--font-mono)',
          fontSize: 11,
          color: 'var(--text-muted)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#49E3A3' }} />
          <span>STUDY GUIDE · ASSISTANT</span>
        </div>
        <span>CTRL+SHIFT+A</span>
      </div>

      <svg
        viewBox="0 0 460 320"
        width="100%"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Stylized architecture preview showing mode selector, question input, and structured response"
      >
        <rect width="460" height="320" fill="#10151A" />
        {/* Subtle technical grid */}
        <path d="M0 80H460M0 160H460M0 240H460M115 0V320M230 0V320M345 0V320" stroke="#F4F7F6" strokeOpacity="0.035" />

        {/* Mode selector bar */}
        <rect x="24" y="22" width="412" height="36" rx="6" fill="#141A1F" stroke="#F4F7F6" strokeOpacity="0.1" />
        <rect x="30" y="28" width="90" height="24" rx="4" fill="#49E3A3" fillOpacity="0.16" stroke="#49E3A3" strokeOpacity="0.45" />
        <text x="75" y="44" textAnchor="middle" fill="#49E3A3" fontSize="11" fontFamily="monospace" fontWeight="600">MCQ</text>
        <text x="175" y="44" textAnchor="middle" fill="#9AA9A5" fontSize="11" fontFamily="monospace">CODE</text>
        <text x="278" y="44" textAnchor="middle" fill="#9AA9A5" fontSize="11" fontFamily="monospace">EXPLAIN</text>
        <text x="380" y="44" textAnchor="middle" fill="#9AA9A5" fontSize="11" fontFamily="monospace">SMART</text>

        {/* Input box */}
        <rect x="24" y="74" width="412" height="82" rx="8" fill="#0B0E11" stroke="#F4F7F6" strokeOpacity="0.12" />
        <rect x="40" y="92" width="230" height="8" rx="4" fill="#C5D1CE" fillOpacity="0.45" />
        <rect x="40" y="108" width="320" height="7" rx="3.5" fill="#9AA9A5" fillOpacity="0.28" />
        <rect x="40" y="124" width="180" height="7" rx="3.5" fill="#9AA9A5" fillOpacity="0.22" />
        <rect x="348" y="126" width="72" height="18" rx="4" fill="#49E3A3" fillOpacity="0.12" stroke="#49E3A3" strokeOpacity="0.3" />
        <text x="384" y="139" textAnchor="middle" fill="#49E3A3" fontSize="9.5" fontFamily="monospace">IMAGE OK</text>

        {/* Pipeline arrow */}
        <path d="M230 156V180" stroke="#49E3A3" strokeWidth="1.5" strokeDasharray="3 3" />
        <circle cx="230" cy="182" r="3" fill="#49E3A3" />

        {/* Response card */}
        <rect x="24" y="192" width="412" height="74" rx="8" fill="#141A1F" stroke="#49E3A3" strokeOpacity="0.32" />
        <rect x="40" y="208" width="142" height="14" rx="4" fill="#49E3A3" fillOpacity="0.2" />
        <text x="48" y="219" fill="#49E3A3" fontSize="10.5" fontFamily="monospace" fontWeight="700">MODE: DIRECT OUTPUT</text>
        <rect x="40" y="232" width="260" height="12" rx="4" fill="#F4F7F6" fillOpacity="0.72" />
        <rect x="372" y="230" width="48" height="18" rx="4" fill="#1B242B" stroke="#F4F7F6" strokeOpacity="0.14" />
        <text x="396" y="242" textAnchor="middle" fill="#C5D1CE" fontSize="9.5" fontFamily="monospace">COPY</text>

        {/* Privacy bar */}
        <rect x="24" y="282" width="412" height="22" rx="4" fill="#0B0E11" stroke="#F4F7F6" strokeOpacity="0.06" />
        <circle cx="38" cy="293" r="3" fill="#49E3A3" />
        <text x="48" y="296.5" fill="#9AA9A5" fontSize="10" fontFamily="monospace">
          cache-control: no-store · historyStored: false
        </text>
      </svg>
    </div>
  );
}
