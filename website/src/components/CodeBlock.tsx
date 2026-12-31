import { Fragment, type ReactNode, useState } from 'react';

const KEYWORDS = new Set([
  'def', 'return', 'while', 'if', 'else', 'elif', 'for', 'in', 'function',
  'const', 'let', 'var', 'class', 'export', 'import', 'from', 'async', 'await',
  'SELECT', 'FROM', 'GROUP', 'BY', 'HAVING', 'AS', 'WHERE', 'COUNT', 'AND', 'OR',
  'true', 'false', 'null', 'None', 'True', 'False', 'new', 'int', 'list', 'number',
]);

function highlightLine(line: string, lineKey: string): ReactNode {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('--')) {
    return <span className="tok-cmt">{line}</span>;
  }

  const tokens = line.split(/(\s+|[()[\]{}.,:;<>!=+\-/*]+)/);
  return tokens.map((tok, i) => {
    if (!tok) return null;
    if ((tok.startsWith('"') && tok.endsWith('"')) || (tok.startsWith("'") && tok.endsWith("'"))) {
      return <span key={`${lineKey}-${i}`} className="tok-str">{tok}</span>;
    }
    if (/^\d+(\.\d+)?$/.test(tok)) {
      return <span key={`${lineKey}-${i}`} className="tok-num">{tok}</span>;
    }
    if (KEYWORDS.has(tok)) {
      return <span key={`${lineKey}-${i}`} className="tok-kw">{tok}</span>;
    }
    return <Fragment key={`${lineKey}-${i}`}>{tok}</Fragment>;
  });
}

export function CodeBlock({ code, language = 'text' }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const lines = code.split('\n');

  return (
    <div className="code-block">
      <div className="code-block-header">
        <span>{language}</span>
        <button type="button" className="code-copy-btn" onClick={handleCopy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre>
        <code>
          {lines.map((line, idx) => (
            <Fragment key={`ln-${idx}`}>
              {highlightLine(line, `ln-${idx}`)}
              {idx < lines.length - 1 ? '\n' : ''}
            </Fragment>
          ))}
        </code>
      </pre>
    </div>
  );
}
