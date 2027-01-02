import { OcryxDatabase } from '../db.js';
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

/**
 * Async `OcryxRepository` adapter wrapping the existing synchronous `node:sqlite`
 * `OcryxDatabase` implementation for zero-duplication local development and tests.
 */
export class SqliteOcryxRepository implements OcryxRepository {
  readonly dialect = 'sqlite' as const;

  constructor(private readonly db: OcryxDatabase) {}

  async init(): Promise<void> {
    // Schema initialization runs in OcryxDatabase constructor.
  }

  async healthCheck(): Promise<{ ok: boolean; dialect: 'sqlite' }> {
    return { ok: true, dialect: 'sqlite' };
  }

  async close(): Promise<void> {
    this.db.close();
  }

  async upsertGoogleUser(input: {
    googleSub: string;
    email: string;
    name: string;
    picture?: string | null;
    defaultProvider?: ProviderId;
  }): Promise<{ user: UserRecord; isNewUser: boolean }> {
    return this.db.upsertGoogleUser(input);
  }

  async getUserById(userId: string): Promise<UserRecord | null> {
    return this.db.getUserById(userId);
  }

  async createSession(
    userId: string,
    ttlMs: number,
    userAgent?: string
  ): Promise<{ rawToken: string; expiresAt: string }> {
    return this.db.createSession(userId, ttlMs, userAgent);
  }

  async getSessionWithUser(rawToken: string): Promise<SessionWithUser | null> {
    return this.db.getSessionWithUser(rawToken);
  }

  async refreshSession(rawToken: string, ttlMs: number): Promise<{ expiresAt: string } | null> {
    return this.db.refreshSession(rawToken, ttlMs);
  }

  async deleteSession(rawToken: string): Promise<void> {
    this.db.deleteSession(rawToken);
  }

  async pruneExpiredSessions(): Promise<void> {
    this.db.pruneExpiredSessions();
  }

  async upsertUserApiKey(
    userId: string,
    provider: ProviderId,
    encrypted: EncryptedPayload,
    keyHint: string,
    status: KeyConnectionStatus = 'connected'
  ): Promise<{ meta: StoredKeyMeta; settingsVersion: number }> {
    return this.db.upsertUserApiKey(userId, provider, encrypted, keyHint, status);
  }

  async getUserApiKey(userId: string, provider: ProviderId): Promise<StoredKeyRow | null> {
    return this.db.getUserApiKey(userId, provider);
  }

  async listUserApiKeys(userId: string): Promise<StoredKeyMeta[]> {
    return this.db.listUserApiKeys(userId);
  }

  async updateUserApiKeyStatus(
    userId: string,
    provider: ProviderId,
    status: KeyConnectionStatus
  ): Promise<StoredKeyMeta | null> {
    return this.db.updateUserApiKeyStatus(userId, provider, status);
  }

  async deleteUserApiKey(
    userId: string,
    provider: ProviderId
  ): Promise<{ deleted: boolean; settingsVersion: number }> {
    return this.db.deleteUserApiKey(userId, provider);
  }

  async updateDefaultProvider(
    userId: string,
    defaultProvider: ProviderId,
    expectedVersion?: number
  ): Promise<{ ok: true; user: UserRecord } | { ok: false; user: UserRecord | null }> {
    return this.db.updateDefaultProvider(userId, defaultProvider, expectedVersion);
  }
}
