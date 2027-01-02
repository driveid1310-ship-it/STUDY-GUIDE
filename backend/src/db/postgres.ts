import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { generateOpaqueToken, hashToken } from '../crypto.js';
import { logger } from '../logger.js';
import type { ProviderId } from '../types.js';
import type {
  EncryptedPayload,
  KeyConnectionStatus,
  OcryxRepository,
  SessionWithUser,
  StoredKeyMeta,
  StoredKeyRow,
  UserRecord,
} from './repository.js';

const { Pool } = pg;

export interface PgQueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number | null;
}

export interface PgClientLike {
  query<T = Record<string, unknown>>(text: string, values?: unknown[]): Promise<PgQueryResult<T>>;
  release(err?: Error | boolean): void;
}

export interface PgPoolLike {
  query<T = Record<string, unknown>>(text: string, values?: unknown[]): Promise<PgQueryResult<T>>;
  connect(): Promise<PgClientLike>;
  end(): Promise<void>;
}

const MIGRATION_VERSION = '0001_initial';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION_FILE = path.resolve(__dirname, '../../migrations/postgres/0001_initial.sql');

function toIso(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  const str = String(val);
  const parsed = Date.parse(str);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : str;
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
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    lastLoginAt: toIso(row.last_login_at),
  };
}

/**
 * Resolves safe SSL config for PostgreSQL connections (Neon / Render).
 * - Remote hosts and `sslmode=require` always enforce TLS certificate validation.
 * - Only `localhost` / `127.0.0.1` allow plaintext connections (for local dev/CI).
 */
export function resolvePgSslConfig(connectionString: string): boolean | { rejectUnauthorized: boolean } {
  try {
    const parsed = new URL(connectionString);
    const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
    if (sslMode === 'disable') return false;
    if (sslMode === 'require' || sslMode === 'verify-full' || sslMode === 'verify-ca') {
      return { rejectUnauthorized: true };
    }
    const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    return isLocal ? false : { rejectUnauthorized: true };
  } catch {
    return { rejectUnauthorized: true };
  }
}

/**
 * PostgreSQL implementation of `OcryxRepository` (Neon Free / standard PostgreSQL).
 *
 * - Parameterized `$1..$N` queries exclusively (zero string interpolation).
 * - Explicit `BEGIN` / `COMMIT` / `ROLLBACK` transactions for multi-statement writes.
 * - Idempotent versioned migrations tracked in `schema_migrations`.
 * - Never logs connection strings, passwords, session tokens, or API keys.
 */
export class PostgresOcryxRepository implements OcryxRepository {
  readonly dialect = 'postgres' as const;
  private readonly pool: PgPoolLike;

  constructor(connectionStringOrPool: string | PgPoolLike) {
    if (typeof connectionStringOrPool === 'string') {
      const createdPool = new Pool({
        connectionString: connectionStringOrPool,
        ssl: resolvePgSslConfig(connectionStringOrPool),
        // Sized conservatively for Neon Free pooled connections & scale-to-zero cold starts
        max: 5,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 15_000,
      });
      // Prevent idle TCP disconnects (e.g. Neon scale-to-zero after 5m) from crashing Node.js.
      // Never log connection strings, credentials, or raw error objects.
      createdPool.on('error', (err) => {
        logger.warn('postgres_idle_client_error', {
          errorType: err instanceof Error ? err.name : 'PoolError',
        });
      });
      this.pool = createdPool as unknown as PgPoolLike;
    } else {
      this.pool = connectionStringOrPool;
    }
  }

  private async withTransaction<T>(fn: (client: PgClientLike) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  async init(): Promise<void> {
    await this.withTransaction(async (client) => {
      await client.query(
        `CREATE TABLE IF NOT EXISTS schema_migrations (
           version TEXT PRIMARY KEY,
           applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
         )`
      );
      const existing = await client.query(
        'SELECT version FROM schema_migrations WHERE version = $1 LIMIT 1',
        [MIGRATION_VERSION]
      );
      if (existing.rows.length > 0) {
        return;
      }
      const sql = fs.readFileSync(MIGRATION_FILE, 'utf8');
      await client.query(sql);
      await client.query(
        'INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING',
        [MIGRATION_VERSION]
      );
    });
  }

  async healthCheck(): Promise<{ ok: boolean; dialect: 'postgres' }> {
    try {
      await this.pool.query('SELECT 1 AS ok');
      return { ok: true, dialect: 'postgres' };
    } catch {
      return { ok: false, dialect: 'postgres' };
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async upsertGoogleUser(input: {
    googleSub: string;
    email: string;
    name: string;
    picture?: string | null;
    defaultProvider?: ProviderId;
  }): Promise<{ user: UserRecord; isNewUser: boolean }> {
    const now = new Date().toISOString();
    const emailLower = input.email.toLowerCase();

    const existing = await this.pool.query(
      'SELECT * FROM users WHERE google_sub = $1 OR email = $2 LIMIT 1',
      [input.googleSub, emailLower]
    );

    if (existing.rows[0]) {
      const id = String(existing.rows[0].id);
      const updated = await this.pool.query(
        `UPDATE users
            SET google_sub = $1,
                email = $2,
                name = $3,
                picture = $4,
                last_login_at = $5,
                updated_at = $6
          WHERE id = $7
          RETURNING *`,
        [input.googleSub, emailLower, input.name, input.picture ?? null, now, now, id]
      );
      return { user: mapUser(updated.rows[0]!), isNewUser: false };
    }

    const id = crypto.randomUUID();
    const defaultProvider = input.defaultProvider ?? 'gemini';
    const created = await this.pool.query(
      `INSERT INTO users (id, google_sub, email, name, picture, default_provider, settings_version, created_at, updated_at, last_login_at)
       VALUES ($1, $2, $3, $4, $5, $6, 1, $7, $8, $9)
       RETURNING *`,
      [id, input.googleSub, emailLower, input.name, input.picture ?? null, defaultProvider, now, now, now]
    );
    return { user: mapUser(created.rows[0]!), isNewUser: true };
  }

  async getUserById(userId: string): Promise<UserRecord | null> {
    const res = await this.pool.query('SELECT * FROM users WHERE id = $1 LIMIT 1', [userId]);
    return res.rows[0] ? mapUser(res.rows[0]) : null;
  }

  async createSession(
    userId: string,
    ttlMs: number,
    userAgent?: string
  ): Promise<{ rawToken: string; expiresAt: string }> {
    const rawToken = generateOpaqueToken(32);
    const idHash = hashToken(rawToken);
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const expiresAt = new Date(now + ttlMs).toISOString();
    const uaHash = userAgent ? hashToken(userAgent).slice(0, 16) : null;

    await this.pool.query(
      `INSERT INTO sessions (id_hash, user_id, expires_at, created_at, last_refreshed_at, user_agent_hash)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [idHash, userId, expiresAt, nowIso, nowIso, uaHash]
    );

    return { rawToken, expiresAt };
  }

  async getSessionWithUser(rawToken: string): Promise<SessionWithUser | null> {
    if (!rawToken || rawToken.length < 16) return null;
    const idHash = hashToken(rawToken);

    const res = await this.pool.query(
      `SELECT s.id_hash, s.expires_at, u.*
         FROM sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.id_hash = $1
        LIMIT 1`,
      [idHash]
    );

    const row = res.rows[0];
    if (!row) return null;

    const expiresAt = toIso(row.expires_at);
    if (Date.parse(expiresAt) <= Date.now()) {
      await this.pool.query('DELETE FROM sessions WHERE id_hash = $1', [idHash]);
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

    await this.pool.query(
      'UPDATE sessions SET expires_at = $1, last_refreshed_at = $2 WHERE id_hash = $3',
      [expiresAt, new Date(now).toISOString(), existing.sessionIdHash]
    );
    return { expiresAt };
  }

  async deleteSession(rawToken: string): Promise<void> {
    if (!rawToken) return;
    await this.pool.query('DELETE FROM sessions WHERE id_hash = $1', [hashToken(rawToken)]);
  }

  async pruneExpiredSessions(): Promise<void> {
    await this.pool.query('DELETE FROM sessions WHERE expires_at <= $1', [new Date().toISOString()]);
  }

  async upsertUserApiKey(
    userId: string,
    provider: ProviderId,
    encrypted: EncryptedPayload,
    keyHint: string,
    status: KeyConnectionStatus = 'connected'
  ): Promise<{ meta: StoredKeyMeta; settingsVersion: number }> {
    const now = new Date().toISOString();

    return this.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO user_api_keys (user_id, provider, encrypted_key, iv, auth_tag, key_hint, status, last_tested_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8)
         ON CONFLICT(user_id, provider) DO UPDATE SET
           encrypted_key = EXCLUDED.encrypted_key,
           iv = EXCLUDED.iv,
           auth_tag = EXCLUDED.auth_tag,
           key_hint = EXCLUDED.key_hint,
           status = EXCLUDED.status,
           last_tested_at = NULL,
           updated_at = EXCLUDED.updated_at`,
        [userId, provider, encrypted.ciphertext, encrypted.iv, encrypted.authTag, keyHint, status, now]
      );

      const userRes = await client.query(
        'UPDATE users SET settings_version = settings_version + 1, updated_at = $1 WHERE id = $2 RETURNING settings_version',
        [now, userId]
      );

      return {
        meta: {
          provider,
          keyHint,
          status,
          lastTestedAt: null,
          updatedAt: now,
        },
        settingsVersion: Number(userRes.rows[0]?.settings_version ?? 1),
      };
    });
  }

  async getUserApiKey(userId: string, provider: ProviderId): Promise<StoredKeyRow | null> {
    const res = await this.pool.query(
      `SELECT provider, encrypted_key, iv, auth_tag, key_hint, status, last_tested_at, updated_at
         FROM user_api_keys
        WHERE user_id = $1 AND provider = $2
        LIMIT 1`,
      [userId, provider]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      provider,
      keyHint: String(row.key_hint),
      status: String(row.status) === 'invalid' ? 'invalid' : 'connected',
      lastTestedAt: row.last_tested_at ? toIso(row.last_tested_at) : null,
      updatedAt: toIso(row.updated_at),
      encrypted: {
        ciphertext: String(row.encrypted_key),
        iv: String(row.iv),
        authTag: String(row.auth_tag),
      },
    };
  }

  async listUserApiKeys(userId: string): Promise<StoredKeyMeta[]> {
    const res = await this.pool.query(
      `SELECT provider, key_hint, status, last_tested_at, updated_at
         FROM user_api_keys
        WHERE user_id = $1`,
      [userId]
    );
    return res.rows.map((row) => ({
      provider: String(row.provider) as ProviderId,
      keyHint: String(row.key_hint),
      status: String(row.status) === 'invalid' ? 'invalid' : 'connected',
      lastTestedAt: row.last_tested_at ? toIso(row.last_tested_at) : null,
      updatedAt: toIso(row.updated_at),
    }));
  }

  async updateUserApiKeyStatus(
    userId: string,
    provider: ProviderId,
    status: KeyConnectionStatus
  ): Promise<StoredKeyMeta | null> {
    const now = new Date().toISOString();
    const res = await this.pool.query(
      `UPDATE user_api_keys
          SET status = $1, last_tested_at = $2, updated_at = $3
        WHERE user_id = $4 AND provider = $5
        RETURNING provider, key_hint, status, last_tested_at, updated_at`,
      [status, now, now, userId, provider]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      provider: String(row.provider) as ProviderId,
      keyHint: String(row.key_hint),
      status: String(row.status) === 'invalid' ? 'invalid' : 'connected',
      lastTestedAt: row.last_tested_at ? toIso(row.last_tested_at) : null,
      updatedAt: toIso(row.updated_at),
    };
  }

  async deleteUserApiKey(
    userId: string,
    provider: ProviderId
  ): Promise<{ deleted: boolean; settingsVersion: number }> {
    const now = new Date().toISOString();

    return this.withTransaction(async (client) => {
      const delRes = await client.query(
        'DELETE FROM user_api_keys WHERE user_id = $1 AND provider = $2',
        [userId, provider]
      );
      const deleted = (delRes.rowCount ?? 0) > 0;
      if (deleted) {
        const userRes = await client.query(
          'UPDATE users SET settings_version = settings_version + 1, updated_at = $1 WHERE id = $2 RETURNING settings_version',
          [now, userId]
        );
        return {
          deleted: true,
          settingsVersion: Number(userRes.rows[0]?.settings_version ?? 1),
        };
      }
      const userRes = await client.query(
        'SELECT settings_version FROM users WHERE id = $1 LIMIT 1',
        [userId]
      );
      return {
        deleted: false,
        settingsVersion: Number(userRes.rows[0]?.settings_version ?? 1),
      };
    });
  }

  async updateDefaultProvider(
    userId: string,
    defaultProvider: ProviderId,
    expectedVersion?: number
  ): Promise<{ ok: true; user: UserRecord } | { ok: false; user: UserRecord | null }> {
    const now = new Date().toISOString();

    if (typeof expectedVersion === 'number') {
      const res = await this.pool.query(
        `UPDATE users
            SET default_provider = $1, settings_version = settings_version + 1, updated_at = $2
          WHERE id = $3 AND settings_version = $4
          RETURNING *`,
        [defaultProvider, now, userId, expectedVersion]
      );
      if (!res.rows[0]) {
        return { ok: false, user: await this.getUserById(userId) };
      }
      return { ok: true, user: mapUser(res.rows[0]) };
    }

    const res = await this.pool.query(
      `UPDATE users
          SET default_provider = $1, settings_version = settings_version + 1, updated_at = $2
        WHERE id = $3
        RETURNING *`,
      [defaultProvider, now, userId]
    );
    if (!res.rows[0]) return { ok: false, user: null };
    return { ok: true, user: mapUser(res.rows[0]) };
  }
}
