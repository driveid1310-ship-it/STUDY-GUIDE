/**
 * Multi-strategy text selection extractor.
 *
 * Google Docs renders document text onto <canvas> elements (`kix-canvas-tile-content`)
 * and isolates keyboard/selection events inside `docs-texteventtarget-iframe`.
 * This helper checks standard DOM selection first, then detects Google Docs canvas
 * architecture honestly — providing a clear manual/clipboard fallback when text
 * cannot be reliably extracted.
 */

export interface SelectionResult {
  text: string;
  source: 'standard-dom' | 'google-docs-iframe' | 'google-docs-canvas' | 'empty';
  requiresManualInput: boolean;
  hint?: string;
}

export function isGoogleDocsDocument(url: string = typeof window !== 'undefined' ? window.location.href : ''): boolean {
  return /^https:\/\/docs\.google\.com\/document\//.test(url);
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof Element)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if ((target as HTMLElement).isContentEditable) return true;
  if (target.closest('[contenteditable="true"], .docs-texteventtarget-iframe, .kix-appview-editor')) {
    return true;
  }
  return false;
}

export function extractSelectedText(doc: Document = document, win: Window = window): SelectionResult {
  // 1. Standard browser selection (works on most web pages)
  const standard = win.getSelection?.()?.toString().trim() ?? '';
  if (standard.length > 0) {
    return {
      text: standard,
      source: 'standard-dom',
      requiresManualInput: false,
    };
  }

  // 2. Check active textarea/input selection
  const active = doc.activeElement;
  if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
    const start = active.selectionStart ?? 0;
    const end = active.selectionEnd ?? 0;
    if (end > start) {
      const slice = active.value.slice(start, end).trim();
      if (slice.length > 0) {
        return {
          text: slice,
          source: 'standard-dom',
          requiresManualInput: false,
        };
      }
    }
  }

  // 3. Google Docs specific handling
  if (isGoogleDocsDocument(win.location?.href ?? '')) {
    const eventIframe = doc.querySelector<HTMLIFrameElement>('iframe.docs-texteventtarget-iframe');
    if (eventIframe?.contentWindow) {
      try {
        const iframeSel = eventIframe.contentWindow.getSelection?.()?.toString().trim() ?? '';
        if (iframeSel.length > 0) {
          return {
            text: iframeSel,
            source: 'google-docs-iframe',
            requiresManualInput: false,
          };
        }
      } catch {
        // Cross-origin or sandboxed access blocked — fall through to honest fallback
      }
    }

    return {
      text: '',
      source: 'google-docs-canvas',
      requiresManualInput: true,
      hint: 'Google Docs renders text on a canvas. Copy the question (Ctrl+C) and click Paste, or type it manually below.',
    };
  }

  return {
    text: '',
    source: 'empty',
    requiresManualInput: true,
    hint: 'Select text on the page, paste from clipboard, or type your question manually.',
  };
}
