import crypto from 'node:crypto';

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  authTag: string;
}

/**
 * Parses a 32-byte AES-256 master key from base64 or hex.
 */
export function parseMasterKey(raw: string): Buffer {
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }
  const b64 = Buffer.from(trimmed, 'base64');
  if (b64.length === 32) {
    return b64;
  }
  throw new Error(
    'ENCRYPTION_MASTER_KEY must be a 32-byte key encoded as 64 hex characters or base64.'
  );
}

/**
 * Encrypts a secret API key at rest using AES-256-GCM with a unique 12-byte random IV.
 */
export function encryptSecret(plaintext: string, masterKey: Buffer): EncryptedPayload {
  if (masterKey.length !== 32) {
    throw new Error('Master key must be exactly 32 bytes for AES-256-GCM.');
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', masterKey, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  };
}

/**
 * Decrypts an AES-256-GCM secret payload in memory. Throws if tampered or key mismatch.
 */
export function decryptSecret(payload: EncryptedPayload, masterKey: Buffer): string {
  if (masterKey.length !== 32) {
    throw new Error('Master key must be exactly 32 bytes for AES-256-GCM.');
  }
  const iv = Buffer.from(payload.iv, 'base64');
  const authTag = Buffer.from(payload.authTag, 'base64');
  const ciphertext = Buffer.from(payload.ciphertext, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', masterKey, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Supports zero-downtime ENCRYPTION_MASTER_KEY rotation: tries the active primary key first,
 * then falls back through any configured ENCRYPTION_PREVIOUS_KEYS.
 */
export function decryptSecretWithFallback(
  payload: EncryptedPayload,
  primaryKey: Buffer,
  previousKeys: Buffer[] = []
): { plaintext: string; usedPreviousKey: boolean } {
  try {
    return { plaintext: decryptSecret(payload, primaryKey), usedPreviousKey: false };
  } catch (err) {
    for (const prevKey of previousKeys) {
      try {
        return { plaintext: decryptSecret(payload, prevKey), usedPreviousKey: true };
      } catch {
        // try next previous key
      }
    }
    throw err;
  }
}

/**
 * Returns a non-reversible masked suffix hint (e.g. "••••a1b2") safe for UI display.
 */
export function maskApiKey(key: string): string {
  const clean = key.trim();
  if (clean.length <= 4) return '••••';
  return `••••${clean.slice(-4)}`;
}

/**
 * Generates a cryptographically strong opaque token (base64url encoded).
 */
export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

/**
 * Hashes an opaque session token or identifier using SHA-256 hex digest.
 * Raw session tokens are never stored in the database.
 */
export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

/**
 * Constant-time string comparison helper for CSRF/state checks.
 */
export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}
