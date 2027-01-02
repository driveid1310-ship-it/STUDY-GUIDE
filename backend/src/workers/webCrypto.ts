/**
 * Pure Web Crypto API helpers for Cloudflare Workers.
 * Zero `node:*` imports.
 *
 * Byte-for-byte compatible with `backend/src/crypto.ts` (Node `node:crypto`):
 *   - AES-256-GCM with 12-byte random IV and 128-bit (16-byte) authentication tag.
 *   - Base64-encoded `{ ciphertext, iv, authTag }` fields stored separately.
 */

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  authTag: string;
}

const GCM_TAG_BYTES = 16;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i]!.toString(16).padStart(2, '0');
  }
  return hex;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

/**
 * Parses a 32-byte AES-256 master key from 64-char hex or base64.
 */
export function parseMasterKeyBytes(raw: string): Uint8Array {
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return hexToBytes(trimmed);
  }
  try {
    const b64 = base64ToBytes(trimmed);
    if (b64.length === 32) {
      return b64;
    }
  } catch {
    // fall through to uniform error
  }
  throw new Error(
    'ENCRYPTION_MASTER_KEY must be a 32-byte key encoded as 64 hex characters or base64.'
  );
}

async function importAesKey(rawKey: Uint8Array, usages: KeyUsage[]): Promise<CryptoKey> {
  if (rawKey.length !== 32) {
    throw new Error('Master key must be exactly 32 bytes for AES-256-GCM.');
  }
  return crypto.subtle.importKey('raw', toArrayBuffer(rawKey), { name: 'AES-GCM', length: 256 }, false, usages);
}

/**
 * Encrypts plaintext with AES-256-GCM using a unique 12-byte IV.
 * Splits the trailing 16-byte Web Crypto tag into `authTag` to match `node:crypto` format.
 */
export async function encryptSecretWeb(
  plaintext: string,
  masterKey: Uint8Array
): Promise<EncryptedPayload> {
  const key = await importAesKey(masterKey, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const combinedBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv), tagLength: 128 },
    key,
    toArrayBuffer(textEncoder.encode(plaintext))
  );
  const combined = new Uint8Array(combinedBuffer);
  const ciphertext = combined.subarray(0, combined.length - GCM_TAG_BYTES);
  const authTag = combined.subarray(combined.length - GCM_TAG_BYTES);
  return {
    ciphertext: bytesToBase64(ciphertext),
    iv: bytesToBase64(iv),
    authTag: bytesToBase64(authTag),
  };
}

/**
 * Decrypts an AES-256-GCM `{ ciphertext, iv, authTag }` payload.
 * Concatenates `ciphertext || authTag` as expected by Web Crypto `subtle.decrypt`.
 */
export async function decryptSecretWeb(
  payload: EncryptedPayload,
  masterKey: Uint8Array
): Promise<string> {
  const key = await importAesKey(masterKey, ['decrypt']);
  const iv = base64ToBytes(payload.iv);
  const ciphertext = base64ToBytes(payload.ciphertext);
  const authTag = base64ToBytes(payload.authTag);
  const combined = new Uint8Array(ciphertext.length + authTag.length);
  combined.set(ciphertext, 0);
  combined.set(authTag, ciphertext.length);

  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv), tagLength: 128 },
    key,
    toArrayBuffer(combined)
  );
  return textDecoder.decode(plainBuffer);
}

/**
 * Zero-downtime ENCRYPTION_MASTER_KEY rotation support.
 */
export async function decryptSecretWithFallbackWeb(
  payload: EncryptedPayload,
  primaryKey: Uint8Array,
  previousKeys: Uint8Array[] = []
): Promise<{ plaintext: string; usedPreviousKey: boolean }> {
  try {
    return { plaintext: await decryptSecretWeb(payload, primaryKey), usedPreviousKey: false };
  } catch (err) {
    for (const prevKey of previousKeys) {
      try {
        return { plaintext: await decryptSecretWeb(payload, prevKey), usedPreviousKey: true };
      } catch {
        // try next rotated key
      }
    }
    throw err;
  }
}

export function maskApiKeyWeb(key: string): string {
  const clean = key.trim();
  if (clean.length <= 4) return '••••';
  return `••••${clean.slice(-4)}`;
}

export function generateOpaqueTokenWeb(bytes = 32): string {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function sha256Base64Url(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', toArrayBuffer(textEncoder.encode(raw)));
  return bytesToBase64Url(new Uint8Array(digest));
}

export async function hashTokenWeb(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', toArrayBuffer(textEncoder.encode(raw)));
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Constant-time string comparison safe for CSRF/state checks.
 */
export function safeEqualWeb(a: string, b: string): boolean {
  const ba = textEncoder.encode(a);
  const bb = textEncoder.encode(b);
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i += 1) {
    diff |= ba[i]! ^ bb[i]!;
  }
  return diff === 0;
}
