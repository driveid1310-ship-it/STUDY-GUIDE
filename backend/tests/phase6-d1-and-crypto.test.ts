import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret, hashToken } from '../src/crypto.js';
import { OcryxDatabase } from '../src/db.js';
import {
  type D1DatabaseLike,
  type D1PreparedStatement,
  type D1Result,
  D1OcryxRepository,
} from '../src/db/d1.js';
import {
  decryptSecretWeb,
  decryptSecretWithFallbackWeb,
  encryptSecretWeb,
  generateOpaqueTokenWeb,
  hashTokenWeb,
  maskApiKeyWeb,
  parseMasterKeyBytes,
  safeEqualWeb,
  sha256Base64Url,
} from '../src/workers/webCrypto.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationPath = path.resolve(__dirname, '../migrations/0001_initial.sql');
const exportScriptPath = path.resolve(__dirname, '../scripts/export-sqlite-to-d1.mjs');

/**
 * Real SQLite-backed D1DatabaseLike test shim executing the exact D1 SQL queries
 * and transactional batch() semantics against `node:sqlite`.
 */
export function createSqliteD1Shim(rawDb?: DatabaseSync): {
  d1: D1DatabaseLike;
  sqlite: DatabaseSync;
} {
  const sqlite = rawDb ?? new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  const schema = fs.readFileSync(migrationPath, 'utf8');
  sqlite.exec(schema);

  const makeStatement = (query: string, boundValues: unknown[] = []): D1PreparedStatement => ({
    bind(...values: unknown[]) {
      return makeStatement(query, values);
    },
    async first<T = Record<string, unknown>>(): Promise<T | null> {
      const row = sqlite.prepare(query).get(...(boundValues as SQLInputValue[]));
      return (row as T | undefined) ?? null;
    },
    async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
      const rows = sqlite.prepare(query).all(...(boundValues as SQLInputValue[])) as T[];
      return { results: rows, success: true, meta: { changes: 0 } };
    },
    async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
      const info = sqlite.prepare(query).run(...(boundValues as SQLInputValue[]));
      return { results: [], success: true, meta: { changes: Number(info.changes) } };
    },
  });

  const d1: D1DatabaseLike = {
    prepare(query: string) {
      return makeStatement(query);
    },
    async batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      sqlite.exec('BEGIN IMMEDIATE;');
      try {
        const results: D1Result<T>[] = [];
        for (const stmt of statements) {
          results.push(await stmt.run<T>());
        }
        sqlite.exec('COMMIT;');
        return results;
      } catch (err) {
        sqlite.exec('ROLLBACK;');
        throw err;
      }
    },
  };

  return { d1, sqlite };
}

describe('OCRYX Phase 6 — Web Crypto ↔ Node Crypto Cross-Runtime Compatibility', () => {
  it('round-trips AES-256-GCM ciphertexts across Node and Web Crypto with identical format', async () => {
    const keyHex = crypto.randomBytes(32).toString('hex');
    const nodeKey = Buffer.from(keyHex, 'hex');
    const webKey = parseMasterKeyBytes(keyHex);
    const secret = 'sk-test-cross-runtime-ocryx-secret-9876';

    // Node encrypt -> Web Crypto decrypt
    const nodePayload = encryptSecret(secret, nodeKey);
    expect(await decryptSecretWeb(nodePayload, webKey)).toBe(secret);

    // Web Crypto encrypt -> Node decrypt
    const webPayload = await encryptSecretWeb(secret, webKey);
    expect(decryptSecret(webPayload, nodeKey)).toBe(secret);

    // Unique random IVs on every encryption
    const webPayload2 = await encryptSecretWeb(secret, webKey);
    expect(webPayload2.iv).not.toBe(webPayload.iv);
    expect(webPayload2.ciphertext).not.toBe(webPayload.ciphertext);
  });

  it('supports zero-downtime key rotation fallback and rejects tampered payloads', async () => {
    const oldKeyHex = crypto.randomBytes(32).toString('hex');
    const newKeyHex = crypto.randomBytes(32).toString('hex');
    const oldKey = parseMasterKeyBytes(oldKeyHex);
    const newKey = parseMasterKeyBytes(newKeyHex);

    const encryptedWithOld = await encryptSecretWeb('AIzaSyRotatedKeyTestValue1234', oldKey);

    // Fails without previousKeys
    await expect(decryptSecretWeb(encryptedWithOld, newKey)).rejects.toThrow();

    // Succeeds with previousKeys fallback
    const rotated = await decryptSecretWithFallbackWeb(encryptedWithOld, newKey, [oldKey]);
    expect(rotated.plaintext).toBe('AIzaSyRotatedKeyTestValue1234');
    expect(rotated.usedPreviousKey).toBe(true);

    // Tampered authTag must throw
    const badTag = Buffer.from(encryptedWithOld.authTag, 'base64');
    badTag[0] = (badTag[0] ?? 0) ^ 0xff;
    await expect(
      decryptSecretWeb({ ...encryptedWithOld, authTag: badTag.toString('base64') }, oldKey)
    ).rejects.toThrow();
  });

  it('matches SHA-256 hashing, PKCE base64url digest, masking, and constant-time comparison', async () => {
    const tok = generateOpaqueTokenWeb(32);
    expect(tok.length).toBeGreaterThanOrEqual(40);
    expect(await hashTokenWeb(tok)).toBe(hashToken(tok));

    const expectedPkce = crypto.createHash('sha256').update(tok).digest('base64url');
    expect(await sha256Base64Url(tok)).toBe(expectedPkce);

    expect(maskApiKeyWeb('sk-1234567890abcd')).toBe('••••abcd');
    expect(maskApiKeyWeb('1234')).toBe('••••');
    expect(safeEqualWeb('abc-123', 'abc-123')).toBe(true);
    expect(safeEqualWeb('abc-123', 'abc-124')).toBe(false);
    expect(safeEqualWeb('short', 'much-longer')).toBe(false);
  });
});

describe('OCRYX Phase 6 — D1 Schema, Repository & SQLite Export/Import', () => {
  it('initializes only zero-history tables with foreign key cascades and indexes', () => {
    const { sqlite } = createSqliteD1Shim();
    try {
      const tables = sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
        .all()
        .map((r) => String((r as { name: string }).name));
      expect(tables).toEqual(['sessions', 'user_api_keys', 'users']);

      const indexes = sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%' ORDER BY name")
        .all()
        .map((r) => String((r as { name: string }).name));
      expect(indexes).toEqual(['idx_sessions_expires_at', 'idx_sessions_user_id']);
    } finally {
      sqlite.close();
    }
  });

  it('executes full D1OcryxRepository CRUD, isolation, expiry, batch updates, and optimistic locking', async () => {
    const { d1, sqlite } = createSqliteD1Shim();
    const repo = new D1OcryxRepository(d1);
    const key = parseMasterKeyBytes(crypto.randomBytes(32).toString('hex'));

    try {
      const u1 = await repo.upsertGoogleUser({
        googleSub: 'sub-1',
        email: 'Alice@Example.com',
        name: 'Alice',
      });
      const u2 = await repo.upsertGoogleUser({
        googleSub: 'sub-2',
        email: 'bob@example.com',
        name: 'Bob',
      });
      expect(u1.isNewUser).toBe(true);
      expect(u1.user.email).toBe('alice@example.com');

      const repeat = await repo.upsertGoogleUser({
        googleSub: 'sub-1',
        email: 'alice@example.com',
        name: 'Alice Updated',
      });
      expect(repeat.isNewUser).toBe(false);
      expect(repeat.user.id).toBe(u1.user.id);
      expect(repeat.user.name).toBe('Alice Updated');

      // Session create / read / refresh / expire / delete
      const sess = await repo.createSession(u1.user.id, 60_000, 'vitest-agent');
      const loaded = await repo.getSessionWithUser(sess.rawToken);
      expect(loaded?.user.id).toBe(u1.user.id);

      const refreshed = await repo.refreshSession(sess.rawToken, 120_000);
      expect(refreshed?.expiresAt).toBeTruthy();

      const expired = await repo.createSession(u2.user.id, -10_000);
      await repo.pruneExpiredSessions();
      expect(await repo.getSessionWithUser(expired.rawToken)).toBeNull();

      // Encrypted BYOK keys isolated per account
      const enc1 = await encryptSecretWeb('sk-alice-secret-key-1111', key);
      const saved = await repo.upsertUserApiKey(u1.user.id, 'openai', enc1, '••••1111');
      expect(saved.settingsVersion).toBe(2);
      expect(await repo.getUserApiKey(u2.user.id, 'openai')).toBeNull();
      expect((await repo.getUserApiKey(u1.user.id, 'openai'))?.keyHint).toBe('••••1111');

      const statusUpdated = await repo.updateUserApiKeyStatus(u1.user.id, 'openai', 'invalid');
      expect(statusUpdated?.status).toBe('invalid');
      expect(statusUpdated?.lastTestedAt).toBeTruthy();

      // Optimistic concurrency conflict detection
      const conflict = await repo.updateDefaultProvider(u1.user.id, 'anthropic', 1);
      expect(conflict.ok).toBe(false);
      expect(conflict.user?.settingsVersion).toBe(2);

      const okUpdate = await repo.updateDefaultProvider(u1.user.id, 'anthropic', 2);
      expect(okUpdate.ok).toBe(true);
      expect(okUpdate.user.defaultProvider).toBe('anthropic');
      expect(okUpdate.user.settingsVersion).toBe(3);

      // Foreign key cascade delete removes sessions and encrypted keys
      sqlite.prepare('DELETE FROM users WHERE id = ?').run(u1.user.id);
      expect(await repo.getSessionWithUser(sess.rawToken)).toBeNull();
      expect(await repo.listUserApiKeys(u1.user.id)).toEqual([]);
    } finally {
      sqlite.close();
    }
  });

  it('exports SQLite -> D1 SQL read-only without decrypting keys and restores verbatim', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ocryx-d1-export-'));
    const srcPath = path.join(tmpDir, 'source.sqlite');
    const outSqlPath = path.join(tmpDir, 'export.sql');
    const key = crypto.randomBytes(32);

    try {
      // Seed legacy Node SQLite database
      const legacy = new OcryxDatabase(srcPath);
      const { user } = legacy.upsertGoogleUser({
        googleSub: 'google-export-1',
        email: 'student@ocryx.test',
        name: "O'Brien Student",
      });
      const encrypted = encryptSecret('sk-export-preserved-key-5678', key);
      legacy.upsertUserApiKey(user.id, 'gemini', encrypted, '••••5678');
      legacy.createSession(user.id, 60_000, 'test-ua');
      legacy.close();

      const { exportSqliteToD1Sql } = await import(exportScriptPath);
      const summary = exportSqliteToD1Sql(srcPath, outSqlPath, { includeSessions: true });
      expect(summary.users).toBe(1);
      expect(summary.userApiKeys).toBe(1);
      expect(summary.sessions).toBe(1);

      const sqlText = fs.readFileSync(outSqlPath, 'utf8');
      expect(sqlText).not.toContain('sk-export-preserved-key-5678');
      expect(sqlText).toContain(encrypted.ciphertext);
      expect(sqlText).toContain("O''Brien Student");

      // Import into fresh D1-schemed SQLite DB and verify exact ciphertext + decryption via Web Crypto
      const { d1, sqlite } = createSqliteD1Shim();
      try {
        sqlite.exec(sqlText);
        const repo = new D1OcryxRepository(d1);
        const importedUser = await repo.getUserById(user.id);
        expect(importedUser?.name).toBe("O'Brien Student");

        const importedKey = await repo.getUserApiKey(user.id, 'gemini');
        expect(importedKey?.encrypted).toEqual(encrypted);
        expect(await decryptSecretWeb(importedKey!.encrypted, new Uint8Array(key))).toBe(
          'sk-export-preserved-key-5678'
        );
      } finally {
        sqlite.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
