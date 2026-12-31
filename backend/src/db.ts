import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { EncryptedPayload } from './crypto.js';
import { generateOpaqueToken, hashToken } from './crypto.js';
import type { ProviderId } from './types.js';

export type KeyConnectionStatus = 'connected' | 'invalid';

export interface UserRecord {
  id: string;
  googleSub: string;
  email: string;
  name: string;
  picture: string | null;
  defaultProvider: ProviderId;
  settingsVersion: number;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string;
}

export interface SessionWithUser {
  sessionIdHash: string;
  expiresAt: string;
  user: UserRecord;
}

export interface StoredKeyMeta {
  provider: ProviderId;
  keyHint: string;
  status: KeyConnectionStatus;
  lastTestedAt: string | null;
  updatedAt: string;
}

export interface StoredKeyRow extends StoredKeyMeta {
  encrypted: EncryptedPayload;
}

/**
 * Zero-history SQLite account store using Node 22 built-in `node:sqlite`.
 *
 * Intentionally stores ONLY:
 * - users (Google identity + synced defaultProvider + optimistic version)
 * - sessions (SHA-256 hashed opaque session tokens + expiry)
 * - user_api_keys (AES-256-GCM encrypted credentials + masked 4-char hint)
 *
 * NEVER creates tables for question, answer, or uploaded image history.
 */
export class OcryxDatabase {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      const dir = path.dirname(dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.migrate();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        google_sub TEXT NOT NULL UNIQUE,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        picture TEXT,
        default_provider TEXT NOT NULL DEFAULT 'gemini',
        settings_version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_login_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        last_refreshed_at TEXT NOT NULL,
        user_agent_hash TEXT,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
      CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

      CREATE TABLE IF NOT EXISTS user_api_keys (
        user_id TEXT NOT NULL,
        provider TEXT NOT NULL,
        encrypted_key TEXT NOT NULL,
        iv TEXT NOT NULL,
        auth_tag TEXT NOT NULL,
        key_hint TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'connected',
        last_tested_at TEXT,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, provider),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);
  }

  private mapUser(row: Record<string, unknown>): UserRecord {
    const prov = String(row.default_provider);
    const defaultProvider: ProviderId =
      prov === 'gemini' || prov === 'openai' || prov === 'anthropic' ? prov : 'gemini';
    return {
      id: String(row.id),
      googleSub: String(row.google_sub),
      email: String(row.email),
      name: String(row.name),
      picture: row.picture ? String(row.picture) : null,
      defaultProvider,
      settingsVersion: Number(row.settings_version),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      lastLoginAt: String(row.last_login_at),
    };
  }

  upsertGoogleUser(input: {
    googleSub: string;
    email: string;
    name: string;
    picture?: string | null;
    defaultProvider?: ProviderId;
  }): { user: UserRecord; isNewUser: boolean } {
    const now = new Date().toISOString();
    const existing = this.db
      .prepare('SELECT * FROM users WHERE google_sub = ? OR email = ? LIMIT 1')
      .get(input.googleSub, input.email.toLowerCase()) as Record<string, unknown> | undefined;

    if (existing) {
      this.db
        .prepare(
          `UPDATE users
             SET google_sub = ?,
                 email = ?,
                 name = ?,
                 picture = ?,
                 last_login_at = ?,
                 updated_at = ?
           WHERE id = ?`
        )
        .run(
          input.googleSub,
          input.email.toLowerCase(),
          input.name,
          input.picture ?? null,
          now,
          now,
          String(existing.id)
        );
      const updated = this.db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(String(existing.id)) as Record<string, unknown>;
      return { user: this.mapUser(updated), isNewUser: false };
    }

    const id = crypto.randomUUID();
    const defaultProvider = input.defaultProvider ?? 'gemini';
    this.db
      .prepare(
        `INSERT INTO users (id, google_sub, email, name, picture, default_provider, settings_version, created_at, updated_at, last_login_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
      )
      .run(
        id,
        input.googleSub,
        input.email.toLowerCase(),
        input.name,
        input.picture ?? null,
        defaultProvider,
        now,
        now,
        now
      );

    const created = this.db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(id) as Record<string, unknown>;
    return { user: this.mapUser(created), isNewUser: true };
  }

  getUserById(userId: string): UserRecord | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(userId) as Record<string, unknown> | undefined;
    return row ? this.mapUser(row) : null;
  }

  createSession(
    userId: string,
    ttlMs: number,
    userAgent?: string
  ): { rawToken: string; expiresAt: string } {
    const rawToken = generateOpaqueToken(32);
    const idHash = hashToken(rawToken);
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const expiresAt = new Date(now + ttlMs).toISOString();
    const uaHash = userAgent ? hashToken(userAgent).slice(0, 16) : null;

    this.db
      .prepare(
        `INSERT INTO sessions (id_hash, user_id, expires_at, created_at, last_refreshed_at, user_agent_hash)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(idHash, userId, expiresAt, nowIso, nowIso, uaHash);

    return { rawToken, expiresAt };
  }

  getSessionWithUser(rawToken: string): SessionWithUser | null {
    if (!rawToken || rawToken.length < 16) return null;
    const idHash = hashToken(rawToken);
    const row = this.db
      .prepare(
        `SELECT s.id_hash, s.expires_at, u.*
           FROM sessions s
           JOIN users u ON u.id = s.user_id
          WHERE s.id_hash = ?
          LIMIT 1`
      )
      .get(idHash) as Record<string, unknown> | undefined;

    if (!row) return null;

    const expiresAt = String(row.expires_at);
    if (Date.parse(expiresAt) <= Date.now()) {
      this.db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(idHash);
      return null;
    }

    return {
      sessionIdHash: String(row.id_hash),
      expiresAt,
      user: this.mapUser(row),
    };
  }

  refreshSession(rawToken: string, ttlMs: number): { expiresAt: string } | null {
    const existing = this.getSessionWithUser(rawToken);
    if (!existing) return null;
    const now = Date.now();
    const expiresAt = new Date(now + ttlMs).toISOString();
    this.db
      .prepare('UPDATE sessions SET expires_at = ?, last_refreshed_at = ? WHERE id_hash = ?')
      .run(expiresAt, new Date(now).toISOString(), existing.sessionIdHash);
    return { expiresAt };
  }

  deleteSession(rawToken: string): void {
    if (!rawToken) return;
    this.db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(hashToken(rawToken));
  }

  pruneExpiredSessions(): void {
    this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(new Date().toISOString());
  }

  upsertUserApiKey(
    userId: string,
    provider: ProviderId,
    encrypted: EncryptedPayload,
    keyHint: string,
    status: KeyConnectionStatus = 'connected'
  ): { meta: StoredKeyMeta; settingsVersion: number } {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO user_api_keys (user_id, provider, encrypted_key, iv, auth_tag, key_hint, status, last_tested_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)
         ON CONFLICT(user_id, provider) DO UPDATE SET
           encrypted_key = excluded.encrypted_key,
           iv = excluded.iv,
           auth_tag = excluded.auth_tag,
           key_hint = excluded.key_hint,
           status = excluded.status,
           last_tested_at = NULL,
           updated_at = excluded.updated_at`
      )
      .run(
        userId,
        provider,
        encrypted.ciphertext,
        encrypted.iv,
        encrypted.authTag,
        keyHint,
        status,
        now
      );

    this.db
      .prepare('UPDATE users SET settings_version = settings_version + 1, updated_at = ? WHERE id = ?')
      .run(now, userId);

    const user = this.getUserById(userId);
    return {
      meta: {
        provider,
        keyHint,
        status,
        lastTestedAt: null,
        updatedAt: now,
      },
      settingsVersion: user?.settingsVersion ?? 1,
    };
  }

  getUserApiKey(userId: string, provider: ProviderId): StoredKeyRow | null {
    const row = this.db
      .prepare(
        `SELECT provider, encrypted_key, iv, auth_tag, key_hint, status, last_tested_at, updated_at
           FROM user_api_keys
          WHERE user_id = ? AND provider = ?
          LIMIT 1`
      )
      .get(userId, provider) as Record<string, unknown> | undefined;

    if (!row) return null;
    return {
      provider,
      keyHint: String(row.key_hint),
      status: String(row.status) === 'invalid' ? 'invalid' : 'connected',
      lastTestedAt: row.last_tested_at ? String(row.last_tested_at) : null,
      updatedAt: String(row.updated_at),
      encrypted: {
        ciphertext: String(row.encrypted_key),
        iv: String(row.iv),
        authTag: String(row.auth_tag),
      },
    };
  }

  listUserApiKeys(userId: string): StoredKeyMeta[] {
    const rows = this.db
      .prepare(
        `SELECT provider, key_hint, status, last_tested_at, updated_at
           FROM user_api_keys
          WHERE user_id = ?`
      )
      .all(userId) as Array<Record<string, unknown>>;

    return rows.map((row) => ({
      provider: String(row.provider) as ProviderId,
      keyHint: String(row.key_hint),
      status: String(row.status) === 'invalid' ? 'invalid' : 'connected',
      lastTestedAt: row.last_tested_at ? String(row.last_tested_at) : null,
      updatedAt: String(row.updated_at),
    }));
  }

  updateUserApiKeyStatus(
    userId: string,
    provider: ProviderId,
    status: KeyConnectionStatus
  ): StoredKeyMeta | null {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `UPDATE user_api_keys
            SET status = ?, last_tested_at = ?, updated_at = ?
          WHERE user_id = ? AND provider = ?`
      )
      .run(status, now, now, userId, provider);

    if (res.changes === 0) return null;
    const row = this.getUserApiKey(userId, provider);
    if (!row) return null;
    return {
      provider: row.provider,
      keyHint: row.keyHint,
      status: row.status,
      lastTestedAt: row.lastTestedAt,
      updatedAt: row.updatedAt,
    };
  }

  deleteUserApiKey(userId: string, provider: ProviderId): { deleted: boolean; settingsVersion: number } {
    const now = new Date().toISOString();
    const res = this.db
      .prepare('DELETE FROM user_api_keys WHERE user_id = ? AND provider = ?')
      .run(userId, provider);

    if (res.changes > 0) {
      this.db
        .prepare('UPDATE users SET settings_version = settings_version + 1, updated_at = ? WHERE id = ?')
        .run(now, userId);
    }

    const user = this.getUserById(userId);
    return {
      deleted: res.changes > 0,
      settingsVersion: user?.settingsVersion ?? 1,
    };
  }

  /**
   * Updates defaultProvider with optional optimistic concurrency check.
   * Returns conflict with the latest UserRecord when another device changed settings concurrently.
   */
  updateDefaultProvider(
    userId: string,
    defaultProvider: ProviderId,
    expectedVersion?: number
  ): { ok: true; user: UserRecord } | { ok: false; user: UserRecord | null } {
    const now = new Date().toISOString();
    if (typeof expectedVersion === 'number') {
      const res = this.db
        .prepare(
          `UPDATE users
              SET default_provider = ?, settings_version = settings_version + 1, updated_at = ?
            WHERE id = ? AND settings_version = ?`
        )
        .run(defaultProvider, now, userId, expectedVersion);

      if (res.changes === 0) {
        return { ok: false, user: this.getUserById(userId) };
      }
    } else {
      this.db
        .prepare(
          `UPDATE users
              SET default_provider = ?, settings_version = settings_version + 1, updated_at = ?
            WHERE id = ?`
        )
        .run(defaultProvider, now, userId);
    }

    const user = this.getUserById(userId);
    if (!user) return { ok: false, user: null };
    return { ok: true, user };
  }

  close(): void {
    this.db.close();
  }
}
