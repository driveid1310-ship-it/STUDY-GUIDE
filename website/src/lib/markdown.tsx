import { Fragment, type ReactNode } from 'react';
import { CodeBlock } from '../components/CodeBlock';

/**
 * Renders inline markdown (**bold**, `code`) safely as JSX with zero innerHTML.
 */
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={`${keyPrefix}-b-${i}`}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(<code key={`${keyPrefix}-c-${i}`}>{token.slice(1, -1)}</code>);
    }
    lastIndex = match.index + token.length;
    i += 1;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

interface Block {
  type: 'code' | 'heading' | 'ul' | 'ol' | 'p';
  lang?: string;
  content: string;
  items?: string[];
}

function parseBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim() || 'text';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) {
        codeLines.push(lines[i] ?? '');
        i += 1;
      }
      blocks.push({ type: 'code', lang, content: codeLines.join('\n') });
      i += 1;
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Heading
    if (/^#{1,4}\s+/.test(line.trim())) {
      blocks.push({ type: 'heading', content: line.trim().replace(/^#{1,4}\s+/, '') });
      i += 1;
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(line.trim())) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ul', content: '', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line.trim())) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ol', content: '', items });
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? '').trim() &&
      !(lines[i] ?? '').trim().startsWith('```') &&
      !/^#{1,4}\s+/.test((lines[i] ?? '').trim()) &&
      !/^[-*]\s+/.test((lines[i] ?? '').trim()) &&
      !/^\d+\.\s+/.test((lines[i] ?? '').trim())
    ) {
      paraLines.push(lines[i] ?? '');
      i += 1;
    }
    blocks.push({ type: 'p', content: paraLines.join(' ') });
  }

  return blocks;
}

export function MarkdownView({
  content,
  isMcq = false,
}: {
  content: string;
  isMcq?: boolean;
}) {
  const trimmed = content.trim();
  if (isMcq && !trimmed.includes('\n') && !trimmed.includes('```')) {
    return (
      <div className="md-output">
        <div className="md-mcq-answer">{trimmed}</div>
      </div>
    );
  }

  const blocks = parseBlocks(trimmed);
  return (
    <div className="md-output">
      {blocks.map((block, idx) => {
        if (block.type === 'code') {
          return <CodeBlock key={`code-${idx}`} code={block.content} language={block.lang} />;
        }
        if (block.type === 'heading') {
          return <h4 key={`h-${idx}`}>{renderInline(block.content, `h-${idx}`)}</h4>;
        }
        if (block.type === 'ul') {
          return (
            <ul key={`ul-${idx}`}>
              {block.items?.map((item, j) => (
                <li key={`li-${idx}-${j}`}>{renderInline(item, `ul-${idx}-${j}`)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={`ol-${idx}`}>
              {block.items?.map((item, j) => (
                <li key={`oi-${idx}-${j}`}>{renderInline(item, `ol-${idx}-${j}`)}</li>
              ))}
            </ol>
          );
        }
        return (
          <Fragment key={`p-${idx}`}>
            <p>{renderInline(block.content, `p-${idx}`)}</p>
          </Fragment>
        );
      })}
    </div>
  );
}
