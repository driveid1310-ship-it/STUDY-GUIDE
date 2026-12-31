/**
 * Privacy-first structured logger.
 * Explicitly strips any content-bearing or secret fields so question text,
 * answers, images, session tokens, and API keys are never written to logs.
 */

const FORBIDDEN_KEYS = new Set([
  'question',
  'answer',
  'prompt',
  'userprompt',
  'systemprompt',
  'image',
  'data',
  'apikey',
  'api_key',
  'x-provider-api-key',
  'x-goog-api-key',
  'x-api-key',
  'authorization',
  'cookie',
  'set-cookie',
  'body',
  'encrypted_key',
  'encryptedkey',
  'encryption_master_key',
  'encryptionmasterkey',
  'session',
  'sessiontoken',
  'token',
  'idtoken',
  'id_token',
  'accesstoken',
  'access_token',
  'clientsecret',
  'client_secret',
  'credential',
  'password',
]);

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> {
  if (!meta) return {};
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (FORBIDDEN_KEYS.has(key.toLowerCase())) {
      clean[key] = '[REDACTED]';
      continue;
    }
    if (typeof value === 'string' && value.length > 160) {
      clean[key] = `${value.slice(0, 157)}...`;
      continue;
    }
    clean[key] = value;
  }
  return clean;
}

export const logger = {
  info(event: string, meta?: Record<string, unknown>): void {
    const entry = {
      ts: new Date().toISOString(),
      level: 'info',
      event,
      ...sanitizeMeta(meta),
    };
    console.log(JSON.stringify(entry));
  },

  warn(event: string, meta?: Record<string, unknown>): void {
    const entry = {
      ts: new Date().toISOString(),
      level: 'warn',
      event,
      ...sanitizeMeta(meta),
    };
    console.warn(JSON.stringify(entry));
  },

  error(event: string, meta?: Record<string, unknown>): void {
    const entry = {
      ts: new Date().toISOString(),
      level: 'error',
      event,
      ...sanitizeMeta(meta),
    };
    console.error(JSON.stringify(entry));
  },
};
