export type StudyMode = 'smart' | 'explanation' | 'mcq' | 'code';
export type ProviderId = 'gemini' | 'openai' | 'anthropic';

export interface GhostSettings {
  x?: number;
  y?: number;
  width: number;
  height: number;
  alwaysOnTop: boolean;
  opacity: number;
  launchOnStartup: boolean;
  backendUrl: string;
  webAppUrl: string;
  mode: StudyMode;
  provider: ProviderId;
  toggleShortcut: string;
  focusShortcut: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  picture?: string | null;
  defaultProvider: ProviderId;
  settingsVersion: number;
}

export interface ProviderStatus {
  id: ProviderId;
  label: string;
  connected: boolean;
  keyHint?: string | null;
  defaultModel?: string;
}

export interface SettingsResponse {
  defaultProvider: ProviderId;
  settingsVersion: number;
  providers: ProviderStatus[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  mode?: StudyMode;
  provider?: ProviderId;
  detectedType?: string;
}

export interface GhostBridge {
  getState: () => Promise<{
    settings: GhostSettings;
    shortcutWarnings: string[];
    hasToken: boolean;
    encryptionAvailable: boolean;
  }>;
  updateSettings: (
    partial: Partial<GhostSettings>
  ) => Promise<{ settings: GhostSettings; shortcutWarnings: string[] }>;
  hide: () => Promise<void>;
  minimize: () => Promise<void>;
  quit: () => Promise<void>;
  getToken: () => Promise<string | null>;
  setToken: (token: string | null) => Promise<boolean>;
  openExternal: (url: string) => Promise<boolean>;
  onFocusInput: (cb: () => void) => () => void;
}

declare global {
  interface Window {
    ocryxGhost?: GhostBridge;
  }
}
