import crypto from 'node:crypto';
import 'dotenv/config';
import { parseMasterKey } from './crypto.js';
import type { ProviderId } from './types.js';

export interface AppConfig {
  port: number;
  nodeEnv: string;
  corsOrigins: string[];
  cookieSameSite?: 'Lax' | 'None';
  defaultProvider: ProviderId;
  aiRequestTimeoutMs: number;
  aiMaxOutputTokens: number;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  dailyRequestQuota: number;
  maxQuestionChars: number;
  maxImageBytes: number;
  allowByok: boolean;
  databasePath: string;
  databaseUrl?: string;
  encryptionMasterKey: Buffer;
  previousEncryptionKeys: Buffer[];
  sessionTtlMs: number;
  frontendUrl: string;
  google: {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
  };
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

let devEphemeralKey: Buffer | null = null;

function resolveEncryptionKey(nodeEnv: string): Buffer {
  const raw = process.env.ENCRYPTION_MASTER_KEY?.trim();
  if (raw) {
    return parseMasterKey(raw);
  }
  if (nodeEnv === 'production') {
    throw new Error(
      'ENCRYPTION_MASTER_KEY is required in production (32-byte key as 64 hex chars or base64).'
    );
  }
  if (!devEphemeralKey) {
    // Non-production dev fallback derived deterministically so local restarts keep dev keys readable
    // ONLY when NODE_ENV !== 'production'.
    devEphemeralKey = crypto
      .createHash('sha256')
      .update(`ocryx-dev-only:${process.cwd()}`)
      .digest();
  }
  return devEphemeralKey;
}

function parsePreviousEncryptionKeys(): Buffer[] {
  const raw = process.env.ENCRYPTION_PREVIOUS_KEYS?.trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((k) => parseMasterKey(k));
}

export function loadConfig(): AppConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const corsRaw =
    process.env.CORS_ORIGINS ??
    'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173';
  const corsOrigins = corsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const port = parseIntEnv('PORT', 8787, 1, 65535);
  const sameSiteRaw = process.env.COOKIE_SAME_SITE?.trim().toLowerCase();
  const cookieSameSite: 'Lax' | 'None' =
    sameSiteRaw === 'none' && nodeEnv === 'production' ? 'None' : 'Lax';
  const frontendUrl = (process.env.FRONTEND_URL?.trim() || 'http://localhost:5173').replace(/\/+$/, '');
  const googleRedirectUri =
    process.env.GOOGLE_REDIRECT_URI?.trim() || `http://localhost:${port}/api/auth/google/callback`;

  return {
    port,
    nodeEnv,
    corsOrigins,
    cookieSameSite,
    defaultProvider: parseProviderEnv(process.env.DEFAULT_PROVIDER),
    aiRequestTimeoutMs: parseIntEnv('AI_REQUEST_TIMEOUT_MS', 30000, 1000, 120000),
    aiMaxOutputTokens: parseIntEnv('AI_MAX_OUTPUT_TOKENS', 1200, 64, 8192),
    rateLimitWindowMs: parseIntEnv('RATE_LIMIT_WINDOW_MS', 60000, 1000, 3600000),
    rateLimitMaxRequests: parseIntEnv('RATE_LIMIT_MAX_REQUESTS', 20, 1, 1000),
    dailyRequestQuota: parseIntEnv('DAILY_REQUEST_QUOTA', 200, 1, 100000),
    maxQuestionChars: parseIntEnv('MAX_QUESTION_CHARS', 12000, 100, 50000),
    maxImageBytes: parseIntEnv('MAX_IMAGE_BYTES', 4 * 1024 * 1024, 1024, 10 * 1024 * 1024),
    allowByok: (process.env.ALLOW_BYOK ?? 'true').toLowerCase() !== 'false',
    databasePath: process.env.DATABASE_PATH?.trim() || './data/ocryx.sqlite',
    databaseUrl: process.env.DATABASE_URL?.trim() || undefined,
    encryptionMasterKey: resolveEncryptionKey(nodeEnv),
    previousEncryptionKeys: parsePreviousEncryptionKeys(),
    sessionTtlMs: parseIntEnv('SESSION_TTL_DAYS', 14, 1, 90) * 24 * 60 * 60 * 1000,
    frontendUrl,
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID?.trim() ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() ?? '',
      redirectUri: googleRedirectUri,
    },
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
