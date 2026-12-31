import type { ProviderId, StudyMode } from './types';

export const DEFAULT_BACKEND_URL = 'http://localhost:8787';
export const DEFAULT_WEB_APP_URL = 'http://localhost:5173';

export const MAX_QUESTION_CHARS = 12000;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const REQUEST_TIMEOUT_MS = 32000;

export const MODES: Array<{
  id: StudyMode;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'mcq',
    label: 'MCQ Only',
    shortLabel: 'MCQ',
    description: 'Returns only the correct option and answer text.',
  },
  {
    id: 'code',
    label: 'Code',
    shortLabel: 'Code',
    description: 'Generate, explain, debug, and optimize code with syntax blocks.',
  },
  {
    id: 'explanation',
    label: 'Explanation',
    shortLabel: 'Explain',
    description: 'Step-by-step solutions, concepts, formulas, and examples.',
  },
  {
    id: 'smart',
    label: 'Smart',
    shortLabel: 'Smart',
    description: 'Auto-detects question type and formats the response accordingly.',
  },
];

export const PROVIDERS: Array<{ id: ProviderId; label: string }> = [
  { id: 'gemini', label: 'Google Gemini' },
  { id: 'anthropic', label: 'Anthropic Claude' },
  { id: 'openai', label: 'OpenAI' },
];

export const STORAGE_ALLOWLIST = new Set<string>([
  'mode',
  'backendUrl',
  'webAppUrl',
  'provider',
  'byokKey',
  'authToken',
  'savedAccounts',
  'enabled',
  'clientId',
]);
