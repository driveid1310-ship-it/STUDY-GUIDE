import { MODES } from '../shared/constants';
import { parseResponseSegments, tokenizeCode } from '../shared/markdown';
import type { SessionState, SolveResponse, StudyMode } from '../shared/types';
import { extractSelectedText } from './selection';

declare const __STUDY_GUIDE_ASSISTANT_CSS__: string;

const HOST_ID = 'study-guide-floating-host';

export class FloatingAssistant {
  private host: HTMLDivElement | null = null;
  private shadow: ShadowRoot | null = null;
  private panel: HTMLDivElement | null = null;
  private textarea: HTMLTextAreaElement | null = null;
  private hintBox: HTMLDivElement | null = null;
  private statusBox: HTMLDivElement | null = null;
  private errorBox: HTMLDivElement | null = null;
  private responseBox: HTMLDivElement | null = null;
  private askBtn: HTMLButtonElement | null = null;
  private bodyEl: HTMLDivElement | null = null;

  private mode: StudyMode = 'mcq';
  private minimized = false;
  private enabled = true;
  private sessionVersion = 1;
  private isLoading = false;

  constructor() {
    this.syncPreferences();
  }

  private async syncPreferences(): Promise<void> {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'GET_PREFERENCES' });
      if (res?.ok && res.preferences) {
        this.mode = res.preferences.mode;
        this.enabled = Boolean(res.preferences.enabled);
      }
      if (res?.ok && res.state) {
        this.enabled = Boolean(res.state.enabled);
        this.sessionVersion = Number(res.state.sessionVersion) || 1;
      }
    } catch {
      // Service worker may be waking up
    }
  }

  public applySessionState(state: SessionState): void {
    this.enabled = state.enabled;
    this.sessionVersion = state.sessionVersion;
    if (!state.enabled) {
      this.clearTransientData();
      this.destroyPanel();
    }
  }

  public triggerEmergencyClose(): void {
    this.enabled = false;
    this.sessionVersion += 1;
    this.clearTransientData();
    this.destroyPanel();
    chrome.runtime.sendMessage({ type: 'SET_ENABLED', enabled: false }).catch(() => {});
  }

  public toggle(prefillText?: string): void {
    if (!this.enabled) return;
    if (this.host) {
      this.close();
      return;
    }
    this.open(prefillText);
  }

  public async open(prefillText?: string): Promise<void> {
    await this.syncPreferences();
    if (!this.enabled) return;
    if (!this.host) {
      this.mount();
    }
    this.minimized = false;
    this.panel?.classList.remove('sg-minimized');
    if (this.bodyEl) this.bodyEl.style.display = 'flex';

    if (typeof prefillText === 'string' && prefillText.trim().length > 0 && this.textarea) {
      this.textarea.value = prefillText.trim();
      this.setHint(null);
    } else {
      const sel = extractSelectedText();
      if (sel.text && this.textarea) {
        this.textarea.value = sel.text;
        this.setHint(null);
      } else {
        this.setHint(sel.hint ?? null);
      }
    }
  }

  public close(): void {
    this.clearTransientData();
    this.destroyPanel();
    chrome.runtime.sendMessage({ type: 'CANCEL_PENDING' }).catch(() => {});
  }

  public clearTransientData(): void {
    if (this.textarea) this.textarea.value = '';
    this.setError(null);
    this.setStatus(null);
    this.clearElement(this.responseBox);
    if (this.responseBox) this.responseBox.style.display = 'none';
    this.isLoading = false;
    if (this.askBtn) this.askBtn.disabled = false;
  }

  private destroyPanel(): void {
    if (this.host) {
      this.host.remove();
      this.host = null;
      this.shadow = null;
      this.panel = null;
      this.textarea = null;
      this.hintBox = null;
      this.statusBox = null;
      this.errorBox = null;
      this.responseBox = null;
      this.askBtn = null;
      this.bodyEl = null;
    }
  }

  private clearElement(el: HTMLElement | null): void {
    if (!el) return;
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  private mount(): void {
    const existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();

    const host = document.createElement('div');
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent =
      typeof __STUDY_GUIDE_ASSISTANT_CSS__ === 'string' ? __STUDY_GUIDE_ASSISTANT_CSS__ : '';
    shadow.appendChild(style);

    const panel = document.createElement('div');
    panel.className = 'sg-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'OCRYX AI Assistant');

    // Header (draggable)
    const header = document.createElement('div');
    header.className = 'sg-header';
    const brand = document.createElement('div');
    brand.className = 'sg-brand';
    const svgNS = 'http://www.w3.org/2000/svg';
    const logo = document.createElementNS(svgNS, 'svg');
    logo.setAttribute('width', '18');
    logo.setAttribute('height', '18');
    logo.setAttribute('viewBox', '0 0 200 200');
    logo.setAttribute('fill', 'none');
    logo.setAttribute('aria-hidden', 'true');
    const outerPath = document.createElementNS(svgNS, 'path');
    outerPath.setAttribute('fill-rule', 'evenodd');
    outerPath.setAttribute('clip-rule', 'evenodd');
    outerPath.setAttribute('fill', '#B00020');
    outerPath.setAttribute(
      'd',
      'M100 22C139 22 170 49 175 84L191 91L174 98C169 135 144 160 112 167L107 187L103 166C134 159 156 135 160 100C148 109 136 112 124 112C129 98 140 86 154 78C147 49 126 32 100 32C74 32 53 49 46 78C60 86 71 98 76 112C64 112 52 109 40 100C44 135 66 159 97 166L93 187L88 167C56 160 31 135 26 98L9 91L25 84C30 49 61 22 100 22Z'
    );
    const facePath = document.createElementNS(svgNS, 'path');
    facePath.setAttribute('fill-rule', 'evenodd');
    facePath.setAttribute('clip-rule', 'evenodd');
    facePath.setAttribute('fill', '#D7263D');
    facePath.setAttribute(
      'd',
      'M62 46C52 60 51 77 61 91C71 98 84 100 94 107C95 96 92 84 82 77C68 68 61 56 62 46ZM138 46C139 56 132 68 118 77C108 84 105 96 106 107C116 100 129 98 139 91C149 77 148 60 138 46ZM42 94C56 101 72 106 88 114L95 117L100 112L105 117L112 114C128 106 144 101 158 94C146 109 132 116 117 120C135 123 144 136 138 151C135 157 128 162 121 164C129 152 129 138 121 130C116 126 109 128 107 136L106 154L103 139L100 176L97 139L94 154L93 136C91 128 84 126 79 130C71 138 71 152 79 164C72 162 65 157 62 151C56 136 65 123 83 120C68 116 54 109 42 94ZM100 118L91 137Q100 132 109 137Z'
    );
    logo.append(outerPath, facePath);
    const title = document.createElement('span');
    title.textContent = 'OCRYX';
    brand.append(logo, title);

    const actions = document.createElement('div');
    actions.className = 'sg-header-actions';

    const minBtn = document.createElement('button');
    minBtn.className = 'sg-icon-btn';
    minBtn.title = 'Minimize';
    minBtn.textContent = '—';
    minBtn.addEventListener('click', () => {
      this.minimized = !this.minimized;
      panel.classList.toggle('sg-minimized', this.minimized);
      if (this.bodyEl) this.bodyEl.style.display = this.minimized ? 'none' : 'flex';
    });

    const closeBtn = document.createElement('button');
    closeBtn.className = 'sg-icon-btn sg-danger';
    closeBtn.title = 'Close and clear temporary data';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => this.close());

    actions.append(minBtn, closeBtn);
    header.append(brand, actions);
    this.enableDrag(header, panel);

    // Body
    const body = document.createElement('div');
    body.className = 'sg-body';

    // Mode selector
    const modeRow = document.createElement('div');
    modeRow.className = 'sg-modes';
    for (const m of MODES) {
      const btn = document.createElement('button');
      btn.className = `sg-mode-btn${m.id === this.mode ? ' sg-active' : ''}`;
      btn.textContent = m.shortLabel;
      btn.title = m.description;
      btn.dataset.mode = m.id;
      btn.addEventListener('click', () => this.setMode(m.id, modeRow));
      modeRow.appendChild(btn);
    }

    // Toolbar
    const toolbar = document.createElement('div');
    toolbar.className = 'sg-toolbar';

    const grabBtn = document.createElement('button');
    grabBtn.className = 'sg-util-btn';
    grabBtn.textContent = 'Use Selection';
    grabBtn.addEventListener('click', () => {
      const sel = extractSelectedText();
      if (sel.text && this.textarea) {
        this.textarea.value = sel.text;
        this.setHint(null);
      } else {
        this.setHint(sel.hint ?? 'No text selected.');
      }
    });

    const pasteBtn = document.createElement('button');
    pasteBtn.className = 'sg-util-btn';
    pasteBtn.textContent = 'Paste';
    pasteBtn.addEventListener('click', async () => {
      try {
        const clip = await navigator.clipboard.readText();
        if (clip.trim() && this.textarea) {
          this.textarea.value = clip.trim();
          this.setHint(null);
        }
      } catch {
        this.setHint('Clipboard access denied. Press Ctrl+V inside the box below.');
      }
    });

    const clearBtn = document.createElement('button');
    clearBtn.className = 'sg-util-btn';
    clearBtn.textContent = 'Clear';
    clearBtn.addEventListener('click', () => this.clearTransientData());

    toolbar.append(grabBtn, pasteBtn, clearBtn);

    const hintBox = document.createElement('div');
    hintBox.className = 'sg-hint';
    hintBox.style.display = 'none';

    const textarea = document.createElement('textarea');
    textarea.className = 'sg-textarea';
    textarea.placeholder = 'Enter or paste your question here… (Ctrl+Enter to submit)';
    textarea.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        this.submit();
      }
    });

    const actionRow = document.createElement('div');
    actionRow.className = 'sg-actions';

    const askBtn = document.createElement('button');
    askBtn.className = 'sg-primary-btn';
    askBtn.textContent = 'Ask AI';
    askBtn.addEventListener('click', () => this.submit());

    const panicBtn = document.createElement('button');
    panicBtn.className = 'sg-util-btn';
    panicBtn.title = 'Turn OCRYX OFF and clear session (Ctrl+Shift+A)';
    panicBtn.textContent = 'OFF';
    panicBtn.addEventListener('click', () => this.triggerEmergencyClose());

    actionRow.append(askBtn, panicBtn);

    const statusBox = document.createElement('div');
    statusBox.className = 'sg-status';
    statusBox.style.display = 'none';

    const errorBox = document.createElement('div');
    errorBox.className = 'sg-error';
    errorBox.style.display = 'none';

    const responseBox = document.createElement('div');
    responseBox.className = 'sg-response';
    responseBox.style.display = 'none';

    body.append(modeRow, toolbar, hintBox, textarea, actionRow, statusBox, errorBox, responseBox);

    const footer = document.createElement('div');
    footer.className = 'sg-footer';
    const left = document.createElement('span');
    left.textContent = 'No history saved';
    const right = document.createElement('span');
    right.textContent = 'Toggle: Ctrl+Shift+A';
    footer.append(left, right);

    panel.append(header, body, footer);
    shadow.appendChild(panel);
    document.documentElement.appendChild(host);

    this.host = host;
    this.shadow = shadow;
    this.panel = panel;
    this.textarea = textarea;
    this.hintBox = hintBox;
    this.statusBox = statusBox;
    this.errorBox = errorBox;
    this.responseBox = responseBox;
    this.askBtn = askBtn;
    this.bodyEl = body;
  }

  private enableDrag(handle: HTMLElement, target: HTMLElement): void {
    let dragging = false;
    let offsetX = 0;
    let offsetY = 0;

    handle.addEventListener('mousedown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      dragging = true;
      const rect = target.getBoundingClientRect();
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
      target.style.right = 'auto';
      target.style.bottom = 'auto';
      target.style.left = `${rect.left}px`;
      target.style.top = `${rect.top}px`;
      e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const maxX = Math.max(0, window.innerWidth - target.offsetWidth);
      const maxY = Math.max(0, window.innerHeight - 40);
      const x = Math.min(maxX, Math.max(0, e.clientX - offsetX));
      const y = Math.min(maxY, Math.max(0, e.clientY - offsetY));
      target.style.left = `${x}px`;
      target.style.top = `${y}px`;
    });

    window.addEventListener('mouseup', () => {
      dragging = false;
    });
  }

  private setMode(mode: StudyMode, row: HTMLElement): void {
    this.mode = mode;
    row.querySelectorAll('.sg-mode-btn').forEach((btn) => {
      btn.classList.toggle('sg-active', (btn as HTMLElement).dataset.mode === mode);
    });
    chrome.runtime.sendMessage({ type: 'SAVE_PREFERENCES', patch: { mode } }).catch(() => {});
  }

  private setHint(text: string | null): void {
    if (!this.hintBox) return;
    if (!text) {
      this.hintBox.style.display = 'none';
      this.hintBox.textContent = '';
    } else {
      this.hintBox.textContent = text;
      this.hintBox.style.display = 'block';
    }
  }

  private setStatus(text: string | null): void {
    if (!this.statusBox) return;
    this.clearElement(this.statusBox);
    if (!text) {
      this.statusBox.style.display = 'none';
      return;
    }
    const spinner = document.createElement('span');
    spinner.className = 'sg-spinner';
    const label = document.createElement('span');
    label.textContent = text;
    this.statusBox.append(spinner, label);
    this.statusBox.style.display = 'flex';
  }

  private setError(text: string | null): void {
    if (!this.errorBox) return;
    if (!text) {
      this.errorBox.style.display = 'none';
      this.errorBox.textContent = '';
    } else {
      this.errorBox.textContent = text;
      this.errorBox.style.display = 'block';
    }
  }

  private async submit(): Promise<void> {
    if (this.isLoading) return;
    const question = this.textarea?.value.trim() ?? '';
    if (!question) {
      this.setError('Please enter or select a question first.');
      return;
    }

    this.isLoading = true;
    if (this.askBtn) this.askBtn.disabled = true;
    this.setError(null);
    this.setStatus('Thinking…');
    if (this.responseBox) {
      this.clearElement(this.responseBox);
      this.responseBox.style.display = 'none';
    }

    const requestVersion = this.sessionVersion;

    try {
      const res = await chrome.runtime.sendMessage({
        type: 'SOLVE_REQUEST',
        sessionVersion: requestVersion,
        payload: { mode: this.mode, question },
      });

      // Discard late responses if disabled, closed, or session restarted
      if (!this.host || !this.enabled || this.sessionVersion !== requestVersion) return;

      if (res?.ok && res.result) {
        this.renderResponse(res.result as SolveResponse);
      } else {
        this.setError(res?.error?.message ?? 'Unable to get an answer from the backend.');
      }
    } catch {
      if (this.host && this.enabled && this.sessionVersion === requestVersion) {
        this.setError('Extension background worker did not respond. Try reloading the page.');
      }
    } finally {
      if (this.sessionVersion === requestVersion) {
        this.isLoading = false;
        if (this.askBtn) this.askBtn.disabled = false;
        this.setStatus(null);
      }
    }
  }

  private renderResponse(result: SolveResponse): void {
    if (!this.responseBox) return;
    this.clearElement(this.responseBox);

    const head = document.createElement('div');
    head.className = 'sg-response-head';
    const meta = document.createElement('span');
    meta.textContent = result.detectedType
      ? `${result.detectedType} · ${result.provider}`
      : `${result.mode.toUpperCase()} · ${result.provider}`;
    const copyAll = document.createElement('button');
    copyAll.className = 'sg-util-btn';
    copyAll.textContent = 'Copy';
    copyAll.addEventListener('click', () => {
      navigator.clipboard.writeText(result.answer).then(() => {
        copyAll.textContent = 'Copied';
        setTimeout(() => (copyAll.textContent = 'Copy'), 1400);
      }).catch(() => {});
    });
    head.append(meta, copyAll);
    this.responseBox.appendChild(head);

    const segments = parseResponseSegments(result.answer);
    for (const seg of segments) {
      if (seg.type === 'text') {
        const div = document.createElement('div');
        div.className = 'sg-text';
        div.textContent = seg.content;
        this.responseBox.appendChild(div);
      } else {
        const wrap = document.createElement('div');
        wrap.className = 'sg-code-wrap';
        const bar = document.createElement('div');
        bar.className = 'sg-code-bar';
        const lang = document.createElement('span');
        lang.textContent = seg.language || 'code';
        const copyCode = document.createElement('button');
        copyCode.className = 'sg-util-btn';
        copyCode.textContent = 'Copy Code';
        copyCode.addEventListener('click', () => {
          navigator.clipboard.writeText(seg.content).then(() => {
            copyCode.textContent = 'Copied';
            setTimeout(() => (copyCode.textContent = 'Copy Code'), 1400);
          }).catch(() => {});
        });
        bar.append(lang, copyCode);

        const pre = document.createElement('pre');
        pre.className = 'sg-code-pre';
        const codeEl = document.createElement('code');
        for (const tok of tokenizeCode(seg.content)) {
          if (tok.kind === 'plain') {
            codeEl.appendChild(document.createTextNode(tok.value));
          } else {
            const span = document.createElement('span');
            span.className = `sg-tok-${tok.kind}`;
            span.textContent = tok.value;
            codeEl.appendChild(span);
          }
        }
        pre.appendChild(codeEl);
        wrap.append(bar, pre);
        this.responseBox.appendChild(wrap);
      }
    }

    this.responseBox.style.display = 'flex';
  }
}
