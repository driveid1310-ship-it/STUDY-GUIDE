import { DEFAULT_BACKEND_URL, DEFAULT_WEB_APP_URL, STORAGE_ALLOWLIST } from './constants';
import type { StudyGuidePreferences } from './types';

function generateClientId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return 'sg_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getDefaultPreferences(): StudyGuidePreferences {
  return {
    mode: 'mcq',
    backendUrl: DEFAULT_BACKEND_URL,
    webAppUrl: DEFAULT_WEB_APP_URL,
    provider: 'gemini',
    byokKey: '',
    authToken: '',
    enabled: true,
    clientId: generateClientId(),
  };
}

/**
 * Strips any key not in STORAGE_ALLOWLIST so question/answer/image data
 * can never be written to persistent storage.
 */
export function sanitizePreferencePatch(
  patch: Record<string, unknown>
): Partial<StudyGuidePreferences> {
  const clean: Partial<StudyGuidePreferences> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (!STORAGE_ALLOWLIST.has(key)) continue;
    if (key === 'mode' && (value === 'mcq' || value === 'code' || value === 'explanation' || value === 'smart')) {
      clean.mode = value;
    } else if (key === 'provider' && (value === 'gemini' || value === 'anthropic' || value === 'openai')) {
      clean.provider = value;
    } else if (key === 'backendUrl' && typeof value === 'string') {
      clean.backendUrl = value.trim().replace(/\/+$/, '') || DEFAULT_BACKEND_URL;
    } else if (key === 'webAppUrl' && typeof value === 'string') {
      clean.webAppUrl = value.trim().replace(/\/+$/, '') || DEFAULT_WEB_APP_URL;
    } else if (key === 'byokKey' && typeof value === 'string') {
      clean.byokKey = value.trim();
    } else if (key === 'authToken' && typeof value === 'string') {
      clean.authToken = value.trim();
    } else if (key === 'savedAccounts' && Array.isArray(value)) {
      clean.savedAccounts = value
        .filter(
          (item): item is NonNullable<StudyGuidePreferences['savedAccounts']>[number] =>
            typeof item === 'object' &&
            item !== null &&
            typeof item.id === 'string' &&
            typeof item.email === 'string' &&
            typeof item.name === 'string' &&
            typeof item.sessionToken === 'string' &&
            item.sessionToken.length >= 16 &&
            (item.defaultProvider === 'gemini' ||
              item.defaultProvider === 'openai' ||
              item.defaultProvider === 'anthropic')
        )
        .slice(0, 5);
    } else if (key === 'enabled' && typeof value === 'boolean') {
      clean.enabled = value;
    } else if (key === 'clientId' && typeof value === 'string' && value.length >= 8) {
      clean.clientId = value;
    }
  }
  return clean;
}

export const STORAGE_KEY = 'studyGuidePreferences';

export async function loadPreferences(): Promise<StudyGuidePreferences> {
  const defaults = getDefaultPreferences();
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return defaults;
  }
  const result = await chrome.storage.local.get(STORAGE_KEY);
  const stored = (result[STORAGE_KEY] ?? {}) as Record<string, unknown>;
  const sanitized = sanitizePreferencePatch(stored);
  const merged: StudyGuidePreferences = { ...defaults, ...sanitized };
  if (!sanitized.clientId) {
    await chrome.storage.local.set({ [STORAGE_KEY]: merged });
  }
  return merged;
}

export async function savePreferences(
  patch: Partial<StudyGuidePreferences>
): Promise<StudyGuidePreferences> {
  const current = await loadPreferences();
  const cleanPatch = sanitizePreferencePatch(patch as Record<string, unknown>);
  const next: StudyGuidePreferences = { ...current, ...cleanPatch };
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.set({ [STORAGE_KEY]: next });
  }
  return next;
}

export async function clearStoredByokKey(): Promise<void> {
  await savePreferences({ byokKey: '' });
}
