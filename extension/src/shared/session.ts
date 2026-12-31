import type { SessionState } from './types';

export interface SessionStateAdapter {
  loadEnabled(): Promise<boolean>;
  persistEnabled(enabled: boolean): Promise<void>;
  onDeactivate?(): void;
  onStateChange?(state: SessionState): void;
}

/**
 * Centralized single source of truth for Study Guide ON/OFF activation state.
 *
 * Guarantees:
 * - Persists ONLY the `enabled` boolean — never questions, answers, or images.
 * - Increments `sessionVersion` on every transition so late async responses from
 *   a previous session are reliably rejected and cannot repopulate the UI.
 * - Debounces duplicate rapid toggle events within `debounceMs` (default 180ms).
 * - Survives service-worker restarts via `hydrate()`.
 */
export class SessionStateManager {
  private enabled = true;
  private sessionVersion = 1;
  private hydrated = false;
  private lastToggleAt = 0;

  constructor(
    private readonly adapter: SessionStateAdapter,
    private readonly debounceMs = 180
  ) {}

  async hydrate(): Promise<SessionState> {
    if (!this.hydrated) {
      this.enabled = await this.adapter.loadEnabled();
      this.hydrated = true;
    }
    return this.getState();
  }

  getState(): SessionState {
    return {
      enabled: this.enabled,
      sessionVersion: this.sessionVersion,
    };
  }

  isRequestCurrent(versionAtStart: number): boolean {
    return this.enabled && this.sessionVersion === versionAtStart;
  }

  async setEnabled(nextEnabled: boolean): Promise<SessionState> {
    await this.hydrate();
    if (this.enabled === nextEnabled) {
      return this.getState();
    }

    this.enabled = nextEnabled;
    this.sessionVersion += 1;

    if (!nextEnabled) {
      this.adapter.onDeactivate?.();
    }

    await this.adapter.persistEnabled(nextEnabled);
    const snapshot = this.getState();
    this.adapter.onStateChange?.(snapshot);
    return snapshot;
  }

  async toggle(now: number = Date.now()): Promise<{ changed: boolean; state: SessionState }> {
    await this.hydrate();
    if (now - this.lastToggleAt < this.debounceMs) {
      return { changed: false, state: this.getState() };
    }
    this.lastToggleAt = now;
    const state = await this.setEnabled(!this.enabled);
    return { changed: true, state };
  }
}
