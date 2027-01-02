import type { ProviderId } from '../types.js';
import { generateOpaqueTokenWeb, hashTokenWeb } from '../workers/webCrypto.js';
import type {
  EncryptedPayload,
  KeyConnectionStatus,
  OcryxRepository,
  SessionWithUser,
  StoredKeyMeta,
  StoredKeyRow,
  UserRecord,
} from './repository.js';

/**
 * Minimal structural subset of Cloudflare's `D1Database` binding API.
 * Keeps zero extra npm dependencies (no `@cloudflare/workers-types` required).
 */
export interface D1ResultMeta {
  changes?: number;
}

export interface D1Result<T = Record<string, unknown>> {
  results?: T[];
  success?: boolean;
  meta?: D1ResultMeta;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatement;
  batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}

function mapUser(row: Record<string, unknown>): UserRecord {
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

/**
 * Cloudflare D1 implementation of `OcryxRepository`.
 * Uses pure Web APIs (`crypto.randomUUID`, `hashTokenWeb`) and D1 `batch()`
 * for atomic multi-statement writes. Zero `node:*` imports.
 */
export class D1OcryxRepository implements OcryxRepository {
  constructor(private readonly db: D1DatabaseLike) {}

  async upsertGoogleUser(input: {
    googleSub: string;
    email: string;
    name: string;
    picture?: string | null;
    defaultProvider?: ProviderId;
  }): Promise<{ user: UserRecord; isNewUser: boolean }> {
    const now = new Date().toISOString();
    const emailLower = input.email.toLowerCase();

    const existing = await this.db
      .prepare('SELECT * FROM users WHERE google_sub = ? OR email = ? LIMIT 1')
      .bind(input.googleSub, emailLower)
      .first<Record<string, unknown>>();

    if (existing) {
      const existingId = String(existing.id);
      await this.db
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
        .bind(input.googleSub, emailLower, input.name, input.picture ?? null, now, now, existingId)
        .run();

      const updated = await this.db
        .prepare('SELECT * FROM users WHERE id = ?')
        .bind(existingId)
        .first<Record<string, unknown>>();

      if (!updated) {
        throw new Error('Failed to reload updated user record from D1.');
      }
      return { user: mapUser(updated), isNewUser: false };
    }

    const id = crypto.randomUUID();
    const defaultProvider = input.defaultProvider ?? 'gemini';

    await this.db
      .prepare(
        `INSERT INTO users (id, google_sub, email, name, picture, default_provider, settings_version, created_at, updated_at, last_login_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
      )
      .bind(id, input.googleSub, emailLower, input.name, input.picture ?? null, defaultProvider, now, now, now)
      .run();

    const created = await this.db
      .prepare('SELECT * FROM users WHERE id = ?')
      .bind(id)
      .first<Record<string, unknown>>();

    if (!created) {
      throw new Error('Failed to load newly created user record from D1.');
    }
    return { user: mapUser(created), isNewUser: true };
  }

  async getUserById(userId: string): Promise<UserRecord | null> {
    const row = await this.db
      .prepare('SELECT * FROM users WHERE id = ?')
      .bind(userId)
      .first<Record<string, unknown>>();
    return row ? mapUser(row) : null;
  }

  async createSession(
    userId: string,
    ttlMs: number,
    userAgent?: string
  ): Promise<{ rawToken: string; expiresAt: string }> {
    const rawToken = generateOpaqueTokenWeb(32);
    const idHash = await hashTokenWeb(rawToken);
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const expiresAt = new Date(now + ttlMs).toISOString();
    const uaHash = userAgent ? (await hashTokenWeb(userAgent)).slice(0, 16) : null;

    await this.db
      .prepare(
        `INSERT INTO sessions (id_hash, user_id, expires_at, created_at, last_refreshed_at, user_agent_hash)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(idHash, userId, expiresAt, nowIso, nowIso, uaHash)
      .run();

    return { rawToken, expiresAt };
  }

  async getSessionWithUser(rawToken: string): Promise<SessionWithUser | null> {
    if (!rawToken || rawToken.length < 16) return null;
    const idHash = await hashTokenWeb(rawToken);

    const row = await this.db
      .prepare(
        `SELECT s.id_hash, s.expires_at, u.*
           FROM sessions s
           JOIN users u ON u.id = s.user_id
          WHERE s.id_hash = ?
          LIMIT 1`
      )
      .bind(idHash)
      .first<Record<string, unknown>>();

    if (!row) return null;

    const expiresAt = String(row.expires_at);
    if (Date.parse(expiresAt) <= Date.now()) {
      await this.db.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(idHash).run();
      return null;
    }

    return {
      sessionIdHash: String(row.id_hash),
      expiresAt,
      user: mapUser(row),
    };
  }

  async refreshSession(rawToken: string, ttlMs: number): Promise<{ expiresAt: string } | null> {
    const existing = await this.getSessionWithUser(rawToken);
    if (!existing) return null;
    const now = Date.now();
    const expiresAt = new Date(now + ttlMs).toISOString();

    await this.db
      .prepare('UPDATE sessions SET expires_at = ?, last_refreshed_at = ? WHERE id_hash = ?')
      .bind(expiresAt, new Date(now).toISOString(), existing.sessionIdHash)
      .run();

    return { expiresAt };
  }

  async deleteSession(rawToken: string): Promise<void> {
    if (!rawToken) return;
    const idHash = await hashTokenWeb(rawToken);
    await this.db.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(idHash).run();
  }

  async pruneExpiredSessions(): Promise<void> {
    await this.db
      .prepare('DELETE FROM sessions WHERE expires_at <= ?')
      .bind(new Date().toISOString())
      .run();
  }

  async upsertUserApiKey(
    userId: string,
    provider: ProviderId,
    encrypted: EncryptedPayload,
    keyHint: string,
    status: KeyConnectionStatus = 'connected'
  ): Promise<{ meta: StoredKeyMeta; settingsVersion: number }> {
    const now = new Date().toISOString();

    // D1 executes batch() atomically inside a single implicit transaction.
    await this.db.batch([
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
        .bind(userId, provider, encrypted.ciphertext, encrypted.iv, encrypted.authTag, keyHint, status, now),
      this.db
        .prepare('UPDATE users SET settings_version = settings_version + 1, updated_at = ? WHERE id = ?')
        .bind(now, userId),
    ]);

    const user = await this.getUserById(userId);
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

  async getUserApiKey(userId: string, provider: ProviderId): Promise<StoredKeyRow | null> {
    const row = await this.db
      .prepare(
        `SELECT provider, encrypted_key, iv, auth_tag, key_hint, status, last_tested_at, updated_at
           FROM user_api_keys
          WHERE user_id = ? AND provider = ?
          LIMIT 1`
      )
      .bind(userId, provider)
      .first<Record<string, unknown>>();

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

  async listUserApiKeys(userId: string): Promise<StoredKeyMeta[]> {
    const res = await this.db
      .prepare(
        `SELECT provider, key_hint, status, last_tested_at, updated_at
           FROM user_api_keys
          WHERE user_id = ?`
      )
      .bind(userId)
      .all<Record<string, unknown>>();

    const rows = res.results ?? [];
    return rows.map((row) => ({
      provider: String(row.provider) as ProviderId,
      keyHint: String(row.key_hint),
      status: String(row.status) === 'invalid' ? 'invalid' : 'connected',
      lastTestedAt: row.last_tested_at ? String(row.last_tested_at) : null,
      updatedAt: String(row.updated_at),
    }));
  }

  async updateUserApiKeyStatus(
    userId: string,
    provider: ProviderId,
    status: KeyConnectionStatus
  ): Promise<StoredKeyMeta | null> {
    const now = new Date().toISOString();
    const res = await this.db
      .prepare(
        `UPDATE user_api_keys
            SET status = ?, last_tested_at = ?, updated_at = ?
          WHERE user_id = ? AND provider = ?`
      )
      .bind(status, now, now, userId, provider)
      .run();

    if ((res.meta?.changes ?? 0) === 0) return null;
    const row = await this.getUserApiKey(userId, provider);
    if (!row) return null;
    return {
      provider: row.provider,
      keyHint: row.keyHint,
      status: row.status,
      lastTestedAt: row.lastTestedAt,
      updatedAt: row.updatedAt,
    };
  }

  async deleteUserApiKey(
    userId: string,
    provider: ProviderId
  ): Promise<{ deleted: boolean; settingsVersion: number }> {
    const now = new Date().toISOString();
    const res = await this.db
      .prepare('DELETE FROM user_api_keys WHERE user_id = ? AND provider = ?')
      .bind(userId, provider)
      .run();

    const deleted = (res.meta?.changes ?? 0) > 0;
    if (deleted) {
      await this.db
        .prepare('UPDATE users SET settings_version = settings_version + 1, updated_at = ? WHERE id = ?')
        .bind(now, userId)
        .run();
    }

    const user = await this.getUserById(userId);
    return {
      deleted,
      settingsVersion: user?.settingsVersion ?? 1,
    };
  }

  async updateDefaultProvider(
    userId: string,
    defaultProvider: ProviderId,
    expectedVersion?: number
  ): Promise<{ ok: true; user: UserRecord } | { ok: false; user: UserRecord | null }> {
    const now = new Date().toISOString();
    if (typeof expectedVersion === 'number') {
      const res = await this.db
        .prepare(
          `UPDATE users
              SET default_provider = ?, settings_version = settings_version + 1, updated_at = ?
            WHERE id = ? AND settings_version = ?`
        )
        .bind(defaultProvider, now, userId, expectedVersion)
        .run();

      if ((res.meta?.changes ?? 0) === 0) {
        return { ok: false, user: await this.getUserById(userId) };
      }
    } else {
      await this.db
        .prepare(
          `UPDATE users
              SET default_provider = ?, settings_version = settings_version + 1, updated_at = ?
            WHERE id = ?`
        )
        .bind(defaultProvider, now, userId)
        .run();
    }

    const user = await this.getUserById(userId);
    if (!user) return { ok: false, user: null };
    return { ok: true, user };
  }
}
