export type StudyMode = 'mcq' | 'code' | 'explanation' | 'smart';

export type ProviderId = 'gemini' | 'anthropic' | 'openai';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export interface ImagePayload {
  mimeType: AllowedImageMimeType;
  /** Base64-encoded image bytes without data URI prefix. */
  data: string;
}

export interface SolveRequest {
  mode: StudyMode;
  question: string;
  image?: ImagePayload;
  provider?: ProviderId;
  model?: string;
}

export interface ProviderRequest {
  systemPrompt: string;
  userPrompt: string;
  image?: ImagePayload;
  model: string;
  apiKey: string;
  maxOutputTokens: number;
  timeoutMs: number;
  signal?: AbortSignal;
}

export interface ProviderResponse {
  answer: string;
  provider: ProviderId;
  model: string;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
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

export interface ProviderStatus {
  id: ProviderId;
  label: string;
  configured: boolean;
  defaultModel: string;
  supportsImages: boolean;
}
