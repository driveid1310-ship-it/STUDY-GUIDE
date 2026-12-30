import type { ParsedSegment } from './types';

/**
 * Safely splits AI responses into plain-text segments and fenced code blocks.
 * Never uses innerHTML or eval. Consumers render code/text via textContent or React nodes.
 */
export function parseResponseSegments(raw: string): ParsedSegment[] {
  const segments: ParsedSegment[] = [];
  const fenceRegex = /```([a-zA-Z0-9_+#.-]*)\r?\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      const before = raw.slice(lastIndex, match.index).trim();
      if (before) segments.push({ type: 'text', content: before });
    }
    const lang = match[1]?.trim() || 'text';
    const code = (match[2] ?? '').replace(/\r?\n$/, '');
    segments.push({ type: 'code', language: lang, content: code });
    lastIndex = fenceRegex.lastIndex;
  }

  if (lastIndex < raw.length) {
    const tail = raw.slice(lastIndex).trim();
    if (tail) segments.push({ type: 'text', content: tail });
  }

  if (segments.length === 0 && raw.trim()) {
    segments.push({ type: 'text', content: raw.trim() });
  }

  return segments;
}

/**
 * Lightweight, safe syntax tokenizer for code blocks.
 * Returns typed tokens rendered as spans without ever touching innerHTML.
 */
export type TokenKind = 'plain' | 'keyword' | 'string' | 'comment' | 'number';

export interface CodeToken {
  kind: TokenKind;
  value: string;
}

const KEYWORDS = new Set([
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'def', 'default',
  'delete', 'do', 'elif', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'float',
  'for', 'from', 'function', 'if', 'import', 'in', 'include', 'int', 'interface', 'lambda',
  'let', 'new', 'none', 'null', 'pass', 'private', 'public', 'return', 'select', 'static',
  'struct', 'switch', 'this', 'throw', 'true', 'try', 'type', 'typeof', 'undefined', 'using',
  'var', 'void', 'where', 'while', 'with', 'yield', 'FROM', 'SELECT', 'WHERE', 'JOIN', 'INSERT',
  'UPDATE', 'DELETE', 'CREATE', 'TABLE', 'ORDER', 'GROUP', 'BY',
]);

const TOKEN_PATTERN =
  /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

export function tokenizeCode(code: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = TOKEN_PATTERN.exec(code)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ kind: 'plain', value: code.slice(lastIndex, match.index) });
    }
    const word = match[0];
    if (word.startsWith('//') || word.startsWith('#') || word.startsWith('/*')) {
      tokens.push({ kind: 'comment', value: word });
    } else if (word.startsWith('"') || word.startsWith("'") || word.startsWith('`')) {
      tokens.push({ kind: 'string', value: word });
    } else if (/^\d/.test(word)) {
      tokens.push({ kind: 'number', value: word });
    } else if (KEYWORDS.has(word)) {
      tokens.push({ kind: 'keyword', value: word });
    } else {
      tokens.push({ kind: 'plain', value: word });
    }
    lastIndex = TOKEN_PATTERN.lastIndex;
  }

  if (lastIndex < code.length) {
    tokens.push({ kind: 'plain', value: code.slice(lastIndex) });
  }
  return tokens;
}
