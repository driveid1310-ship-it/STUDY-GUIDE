export type StudyMode = 'mcq' | 'code' | 'explanation' | 'smart';

export type ProviderId = 'gemini' | 'anthropic' | 'openai';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export interface ImageAttachment {
  mimeType: AllowedImageMimeType;
  /** Base64 without data URI prefix. Kept ONLY in memory; never persisted. */
  data: string;
  previewUrl: string;
  sizeBytes: number;
  name: string;
}

/** Authoritative activation state shared across popup, service worker, and content scripts. */
export interface SessionState {
  enabled: boolean;
  /** Monotonically increasing counter incremented on every toggle so late responses are discarded. */
  sessionVersion: number;
}

/**
 * Strictly preference-only settings persisted in chrome.storage.local.
 * NEVER add question, answer, prompt, or image fields here.
 */
export interface SavedExtensionAccount {
  id: string;
  email: string;
  name: string;
  defaultProvider: ProviderId;
  /** Opaque revocable backend session token (NEVER a raw AI API key). */
  sessionToken: string;
}

export interface StudyGuidePreferences {
  mode: StudyMode;
  backendUrl: string;
  /** OCRYX web app URL used for Google sign-in and encrypted API key management (/settings). */
  webAppUrl?: string;
  provider: ProviderId;
  /** Legacy optional BYOK field — kept only for clearing old entries; prefer encrypted /settings vault. */
  byokKey: string;
  /** Opaque revocable backend session token (NEVER a raw AI provider API key). */
  authToken?: string;
  /** Saved Google accounts on this device (opaque session tokens only, max 5). */
  savedAccounts?: SavedExtensionAccount[];
  /** Single source of truth for OCRYX ON/OFF state. */
  enabled: boolean;
  /** Anonymous non-content ID used solely for backend rate limiting / quotas. */
  clientId: string;
}

export interface SolveResponse {
  answer: string;
  mode: StudyMode;
  detectedType?: string;
  provider: ProviderId;
  model: string;
  accessMode: 'owner-funded' | 'byok';
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
  quota: {
    dailyUsed: number;
    dailyLimit: number;
    remaining: number;
  };
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  defaultProvider: ProviderId;
  aiConfigured: boolean;
  allowByok: boolean;
  historyStored: boolean;
  providers: Array<{
    id: ProviderId;
    label: string;
    configured: boolean;
    defaultModel: string;
    supportsImages: boolean;
  }>;
}

export type ExtensionMessage =
  | {
      type: 'SOLVE_REQUEST';
      sessionVersion?: number;
      payload: {
        mode: StudyMode;
        question: string;
        image?: { mimeType: AllowedImageMimeType; data: string };
        provider?: ProviderId;
      };
    }
  | { type: 'CANCEL_PENDING' }
  | { type: 'CHECK_HEALTH' }
  | { type: 'GET_SESSION_STATE' }
  | { type: 'SET_ENABLED'; enabled: boolean }
  | { type: 'TOGGLE_ENABLED' }
  | { type: 'SESSION_STATE_CHANGED'; state: SessionState }
  | { type: 'EMERGENCY_CLOSE' }
  | { type: 'TOGGLE_ASSISTANT' }
  | { type: 'OPEN_ASSISTANT'; prefillText?: string }
  | { type: 'REACTIVATE_SESSION' }
  | { type: 'GET_PREFERENCES' }
  | { type: 'SAVE_PREFERENCES'; patch: Partial<StudyGuidePreferences> };

export interface ParsedSegment {
  type: 'text' | 'code';
  content: string;
  language?: string;
}
