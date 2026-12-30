import 'dotenv/config';
import type { ProviderId } from './types.js';

export interface AppConfig {
  port: number;
  nodeEnv: string;
  corsOrigins: string[];
  defaultProvider: ProviderId;
  aiRequestTimeoutMs: number;
  aiMaxOutputTokens: number;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  dailyRequestQuota: number;
  maxQuestionChars: number;
  maxImageBytes: number;
  allowByok: boolean;
  providers: {
    gemini: { apiKey: string; defaultModel: string };
    anthropic: { apiKey: string; defaultModel: string };
    openai: { apiKey: string; defaultModel: string };
  };
}

function parseIntEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

function parseProviderEnv(raw: string | undefined): ProviderId {
  if (raw === 'gemini' || raw === 'anthropic' || raw === 'openai') {
    return raw;
  }
  return 'gemini';
}

export function loadConfig(): AppConfig {
  const corsRaw = process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173';
  const corsOrigins = corsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    port: parseIntEnv('PORT', 8787, 1, 65535),
    nodeEnv: process.env.NODE_ENV ?? 'development',
    corsOrigins,
    defaultProvider: parseProviderEnv(process.env.DEFAULT_PROVIDER),
    aiRequestTimeoutMs: parseIntEnv('AI_REQUEST_TIMEOUT_MS', 30000, 1000, 120000),
    aiMaxOutputTokens: parseIntEnv('AI_MAX_OUTPUT_TOKENS', 1200, 64, 8192),
    rateLimitWindowMs: parseIntEnv('RATE_LIMIT_WINDOW_MS', 60000, 1000, 3600000),
    rateLimitMaxRequests: parseIntEnv('RATE_LIMIT_MAX_REQUESTS', 20, 1, 1000),
    dailyRequestQuota: parseIntEnv('DAILY_REQUEST_QUOTA', 200, 1, 100000),
    maxQuestionChars: parseIntEnv('MAX_QUESTION_CHARS', 12000, 100, 50000),
    maxImageBytes: parseIntEnv('MAX_IMAGE_BYTES', 4 * 1024 * 1024, 1024, 10 * 1024 * 1024),
    allowByok: (process.env.ALLOW_BYOK ?? 'true').toLowerCase() !== 'false',
    providers: {
      gemini: {
        apiKey: process.env.GEMINI_API_KEY?.trim() ?? '',
        defaultModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
      },
      anthropic: {
        apiKey: process.env.ANTHROPIC_API_KEY?.trim() ?? '',
        defaultModel: process.env.ANTHROPIC_MODEL?.trim() || 'claude-sonnet-4-6',
      },
      openai: {
        apiKey: process.env.OPENAI_API_KEY?.trim() ?? '',
        defaultModel: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
      },
    },
  };
}
