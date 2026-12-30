import { useState } from 'react';
import { parseResponseSegments, tokenizeCode } from '../shared/markdown';
import type { SolveResponse } from '../shared/types';

interface ResponseViewProps {
  result: SolveResponse;
}

export function ResponseView({ result }: ResponseViewProps) {
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const segments = parseResponseSegments(result.answer);

  const handleCopyAll = async () => {
    try {
      await navigator.clipboard.writeText(result.answer);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1400);
    } catch {
      // Clipboard denied
    }
  };

  const handleCopyCode = async (code: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1400);
    } catch {
      // Clipboard denied
    }
  };

  return (
    <section className="sg-response-card" aria-label="AI response">
      <div className="sg-response-meta">
        <span>
          {result.detectedType ? `${result.detectedType} · ` : `${result.mode.toUpperCase()} · `}
          {result.provider} ({result.accessMode})
        </span>
        <button type="button" className="sg-btn-xs" onClick={handleCopyAll}>
          {copiedAll ? 'Copied' : 'Copy'}
        </button>
      </div>

      <div className="sg-response-body">
        {segments.map((seg, idx) =>
          seg.type === 'text' ? (
            <p key={idx} className="sg-response-text">
              {seg.content}
            </p>
          ) : (
            <div key={idx} className="sg-code-block">
              <div className="sg-code-header">
                <span>{seg.language || 'code'}</span>
                <button
                  type="button"
                  className="sg-btn-xs"
                  onClick={() => handleCopyCode(seg.content, idx)}
                >
                  {copiedIdx === idx ? 'Copied' : 'Copy code'}
                </button>
              </div>
              <pre className="sg-code-pre">
                <code>
                  {tokenizeCode(seg.content).map((tok, tIdx) =>
                    tok.kind === 'plain' ? (
                      tok.value
                    ) : (
                      <span key={tIdx} className={`sg-tok-${tok.kind}`}>
                        {tok.value}
                      </span>
                    )
                  )}
                </code>
              </pre>
            </div>
          )
        )}
      </div>

      {result.quota && (
        <div className="sg-quota-line">
          Daily quota: {result.quota.dailyUsed} / {result.quota.dailyLimit} used
        </div>
      )}
    </section>
  );
}
