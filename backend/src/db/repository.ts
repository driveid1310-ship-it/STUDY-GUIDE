import type { EncryptedPayload } from '../crypto.js';
import type { KeyConnectionStatus, SessionWithUser, StoredKeyMeta, StoredKeyRow, UserRecord } from '../db.js';
import type { ProviderId } from '../types.js';

export type { KeyConnectionStatus, SessionWithUser, StoredKeyMeta, StoredKeyRow, UserRecord, EncryptedPayload };

export type DatabaseDialect = 'sqlite' | 'postgres' | 'd1';

/**
 * Runtime-agnostic async repository interface shared across:
 *   - Local SQLite (`node:sqlite` via `SqliteOcryxRepository`)
 *   - Render / Neon PostgreSQL (`pg` via `PostgresOcryxRepository`)
 *   - Cloudflare Workers D1 (`D1OcryxRepository`, preserved optional path)
 *
 * Zero-history invariant: no methods exist for storing prompts, answers, or images.
 */
export interface OcryxRepository {
  readonly dialect?: DatabaseDialect;

  init?(): Promise<void>;
  healthCheck?(): Promise<{ ok: boolean; dialect: DatabaseDialect }>;
  close?(): Promise<void>;

  upsertGoogleUser(input: {
    googleSub: string;
    email: string;
    name: string;
    picture?: string | null;
    defaultProvider?: ProviderId;
  }): Promise<{ user: UserRecord; isNewUser: boolean }>;

  getUserById(userId: string): Promise<UserRecord | null>;

  createSession(
    userId: string,
    ttlMs: number,
    userAgent?: string
  ): Promise<{ rawToken: string; expiresAt: string }>;

  getSessionWithUser(rawToken: string): Promise<SessionWithUser | null>;

  refreshSession(rawToken: string, ttlMs: number): Promise<{ expiresAt: string } | null>;

  deleteSession(rawToken: string): Promise<void>;

  pruneExpiredSessions(): Promise<void>;

  upsertUserApiKey(
    userId: string,
    provider: ProviderId,
    encrypted: EncryptedPayload,
    keyHint: string,
    status?: KeyConnectionStatus
  ): Promise<{ meta: StoredKeyMeta; settingsVersion: number }>;

  getUserApiKey(userId: string, provider: ProviderId): Promise<StoredKeyRow | null>;

  listUserApiKeys(userId: string): Promise<StoredKeyMeta[]>;

  updateUserApiKeyStatus(
    userId: string,
    provider: ProviderId,
    status: KeyConnectionStatus
  ): Promise<StoredKeyMeta | null>;

  deleteUserApiKey(
    userId: string,
    provider: ProviderId
  ): Promise<{ deleted: boolean; settingsVersion: number }>;

  updateDefaultProvider(
    userId: string,
    defaultProvider: ProviderId,
    expectedVersion?: number
  ): Promise<{ ok: true; user: UserRecord } | { ok: false; user: UserRecord | null }>;
}
